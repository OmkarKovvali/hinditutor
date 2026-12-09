# Modal Cloud Sandbox Workers

Run 1 or 5+ tickets in parallel in ephemeral cloud Linux containers (**4 vCPU, 8 GB RAM**, Node 22 + `ffmpeg` + `gh` + coding CLI) with **zero RAM/CPU used on your Mac**. Each container runs `npm run verify`, opens a PR with proof, and destroys itself immediately on exit.

## One-Time Setup (2 minutes)

1. **Install & authenticate Modal:**
   ```bash
   pip install modal
   modal setup
   ```

2. **Create the Modal secret** (never committed to git):
   ```bash
   modal secret create hinditutor-worker-secrets \
     GITHUB_TOKEN="ghp_..." \
     ANTHROPIC_API_KEY="sk-ant-..." \
     OPENAI_API_KEY="sk-..."
   ```
   *(You only need `ANTHROPIC_API_KEY` if using `--cli claude`, or `OPENAI_API_KEY` if using `--cli codex`.)*

3. **Dispatch tickets (single or parallel fan-out):**
   ```bash
   # Single ticket
   modal run cloud/modal_worker.py --tickets "tickets/T05-feature.md"

   # 3 tickets in parallel across 3 ephemeral cloud containers
   modal run cloud/modal_worker.py --tickets "tickets/T05.md,tickets/T06.md,tickets/T07.md"

   # Use Codex CLI instead of Claude Code
   modal run cloud/modal_worker.py --tickets "tickets/T05.md" --cli codex
   ```

## How It Works With Your Local Coordinator (Antigravity)
1. You & your agent design the spec/contracts and write `tickets/T05-*.md` right in chat, then push to `main`.
2. Your agent runs `modal run cloud/modal_worker.py --tickets "..."` — Modal fans out N cloud containers in parallel.
3. Each cloud worker implements its ticket, loops on `npm run verify` until green, and opens a GitHub PR (which triggers `.github/workflows/ci.yml`).
4. Come back to chat and say *"review my open PRs"* — your agent pulls the diffs and CI status so you just approve & merge.
