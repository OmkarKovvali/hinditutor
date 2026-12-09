"""
Ephemeral Modal Cloud Sandbox Worker for HindiTutor (and any Agent-Native repo).

Spawns 1 isolated Linux container (4 vCPU, 8 GB RAM) per ticket:
  1. Clones the repo and creates branch `agent/<ticket-slug>`
  2. Reads AGENTS.md + the ticket markdown file
  3. Runs a coding CLI (Claude Code or Codex) in non-interactive mode
  4. Runs the incorruptible gate (`npm run verify`) with up to 2 auto-fix retries
  5. Commits, pushes, opens a GitHub PR with proof, and destroys the container

Usage (single ticket):
  modal run cloud/modal_worker.py --tickets "tickets/T05-example.md"

Usage (parallel fan-out across multiple tickets in the cloud):
  modal run cloud/modal_worker.py --tickets "tickets/T05.md,tickets/T06.md,tickets/T07.md"
"""

from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path
import modal

APP_NAME = "hinditutor-cloud-worker"
DEFAULT_REPO = "OmkarKovvali/hinditutor"

worker_image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git", "curl", "ffmpeg", "ca-certificates", "gnupg")
    .run_commands(
        # Node.js 22 LTS
        "curl -fsSL https://deb.nodesource.com/setup_22.x | bash -",
        "apt-get install -y nodejs",
        # GitHub CLI (`gh`)
        "curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg "
        "| dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg",
        "chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg",
        'echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] '
        'https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list',
        "apt-get update && apt-get install -y gh",
        # Coding CLIs (install both so you can switch with --cli claude|codex)
        "npm install -g @anthropic-ai/claude-code @openai/codex",
    )
)

app = modal.App(APP_NAME)


def _run(cmd: list[str], cwd: Path, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env or os.environ.copy(),
        text=True,
        capture_output=True,
    )


def _slugify(ticket_path: str) -> str:
    stem = Path(ticket_path).stem.lower()
    return re.sub(r"[^a-z0-9-]+", "-", stem).strip("-") or "ticket"


@app.function(
    image=worker_image,
    cpu=4.0,
    memory=8192,
    timeout=1200,
    secrets=[modal.Secret.from_name("hinditutor-worker-secrets")],
)
def run_ticket(
    ticket_path: str,
    repo: str = DEFAULT_REPO,
    cli: str = "claude",
    max_fix_retries: int = 2,
) -> dict:
    """Execute one ticket in an isolated ephemeral cloud container and open a PR."""
    gh_token = os.environ.get("GITHUB_TOKEN", "").strip()
    if not gh_token:
        raise RuntimeError("Missing GITHUB_TOKEN in Modal secret 'hinditutor-worker-secrets'.")

    workdir = Path("/tmp/workspace")
    if workdir.exists():
        subprocess.run(["rm", "-rf", str(workdir)], check=True)

    clone_url = f"https://x-access-token:{gh_token}@github.com/{repo}.git"
    clone = _run(["git", "clone", "--depth", "1", clone_url, str(workdir)], cwd=Path("/tmp"))
    if clone.returncode != 0:
        raise RuntimeError(f"git clone failed: {clone.stderr[:400]}")

    # Configure git author
    _run(["git", "config", "user.name", "HindiTutor Cloud Agent"], cwd=workdir)
    _run(["git", "config", "user.email", "agent@hinditutor.local"], cwd=workdir)

    slug = _slugify(ticket_path)
    branch = f"agent/{slug}"
    _run(["git", "checkout", "-b", branch], cwd=workdir)

    # Install deps upfront (resolve fresh Linux x64 optional binaries like lightningcss cleanly)
    (workdir / "package-lock.json").unlink(missing_ok=True)
    install = _run(["npm", "install", "--no-audit", "--no-fund", "--no-package-lock"], cwd=workdir)
    _run(["git", "checkout", "--", "package-lock.json"], cwd=workdir)
    if install.returncode != 0:
        raise RuntimeError(f"npm ci failed: {install.stderr[:400]}")

    agents_md = (workdir / "AGENTS.md").read_text() if (workdir / "AGENTS.md").exists() else ""
    ticket_file = workdir / ticket_path
    if not ticket_file.exists():
        raise RuntimeError(f"Ticket file not found in repo: {ticket_path}")
    ticket_body = ticket_file.read_text()

    base_prompt = (
        f"You are an autonomous cloud worker executing ticket `{ticket_path}`.\n\n"
        f"## Repository Rules (AGENTS.md)\n{agents_md}\n\n"
        f"## Ticket Specification\n{ticket_body}\n\n"
        "Follow strict TDD: (1) write a failing Vitest or Playwright test FIRST, "
        "(2) implement the smallest clean fix/feature until `npm run verify` passes, "
        "(3) NEVER weaken or delete existing tests. "
        "Do NOT commit or push; the outer harness handles git and PR creation."
    )

    def invoke_cli(prompt_text: str) -> subprocess.CompletedProcess[str]:
        if cli == "codex":
            return _run(
                ["codex", "exec", "--full-auto", prompt_text],
                cwd=workdir,
            )
        return _run(
            [
                "claude",
                "-p",
                prompt_text,
                "--allowedTools",
                "Bash,Read,Edit,Write,Glob,Grep",
            ],
            cwd=workdir,
        )

    # 1. Initial implementation pass
    agent_run = invoke_cli(base_prompt)

    # 2. Incorruptible verification loop (`npm run verify`)
    verify = _run(["npm", "run", "verify"], cwd=workdir)
    attempts = 0
    while verify.returncode != 0 and attempts < max_fix_retries:
        attempts += 1
        fix_prompt = (
            "`npm run verify` failed. Fix all errors below without weakening any checks or boundaries:\n\n"
            f"STDOUT:\n{verify.stdout[-3000:]}\n\nSTDERR:\n{verify.stderr[-3000:]}"
        )
        invoke_cli(fix_prompt)
        verify = _run(["npm", "run", "verify"], cwd=workdir)

    verify_passed = verify.returncode == 0
    verify_tail = (verify.stdout + "\n" + verify.stderr)[-2000:].strip()

    # Check if any files changed + enforce owned_paths from ticket frontmatter
    status = _run(["git", "status", "--porcelain"], cwd=workdir)
    if not status.stdout.strip():
        return {
            "ticket": ticket_path,
            "branch": branch,
            "verifyPassed": verify_passed,
            "prUrl": None,
            "note": "No file changes produced by agent.",
            "agentStderr": agent_run.stderr[-500:],
        }

    changed_files = [
        line[3:].strip() for line in status.stdout.splitlines() if len(line) > 3
    ]
    owned_check = _run(
        ["node", "scripts/check-owned-paths.mjs", ticket_path, *changed_files],
        cwd=workdir,
    )
    if owned_check.returncode != 0:
        verify_passed = False
        verify_tail = f"{verify_tail}\n\n{owned_check.stderr}"

    # Commit & push
    _run(["git", "add", "-A"], cwd=workdir)
    commit_msg = f"feat({slug}): implement {ticket_path}" + ("" if verify_passed else " [WIP - verify failed]")
    _run(["git", "commit", "-m", commit_msg], cwd=workdir)
    push = _run(["git", "push", "-u", "origin", branch], cwd=workdir)
    if push.returncode != 0:
        raise RuntimeError(f"git push failed: {push.stderr[:400]}")

    # Open PR via `gh`
    pr_title = f"[{slug}] {ticket_path}"
    pr_body = (
        f"## Ticket\n- `{ticket_path}` (executed in ephemeral Modal cloud sandbox via `{cli}`)\n\n"
        f"## Verification Gate (`npm run verify`)\n"
        f"- Status: {'✅ PASSED' if verify_passed else '❌ FAILED (draft)'}\n"
        f"- Auto-fix retries used: {attempts}/{max_fix_retries}\n\n"
        f"```\n{verify_tail}\n```\n"
    )
    pr_cmd = ["gh", "pr", "create", "--repo", repo, "--head", branch, "--title", pr_title, "--body", pr_body]
    if not verify_passed:
        pr_cmd.append("--draft")

    env = os.environ.copy()
    env["GH_TOKEN"] = gh_token
    pr = _run(pr_cmd, cwd=workdir, env=env)
    pr_url = pr.stdout.strip().splitlines()[-1] if pr.returncode == 0 and pr.stdout.strip() else None

    return {
        "ticket": ticket_path,
        "branch": branch,
        "verifyPassed": verify_passed,
        "retries": attempts,
        "prUrl": pr_url,
    }


@app.local_entrypoint()
def main(
    tickets: str,
    repo: str = DEFAULT_REPO,
    cli: str = "claude",
):
    """Fan out one or more comma-separated ticket paths in parallel on Modal."""
    ticket_list = [t.strip() for t in tickets.split(",") if t.strip()]
    if not ticket_list:
        raise ValueError("Provide at least one ticket path via --tickets")

    print(f"Dispatching {len(ticket_list)} cloud worker(s) on Modal ({cli})...")
    results = list(
        run_ticket.map(
            ticket_list,
            kwargs={"repo": repo, "cli": cli},
        )
    )
    print(json.dumps(results, indent=2))
