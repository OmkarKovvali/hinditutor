#!/usr/bin/env node
/**
 * Ephemeral full-stack Blaxel PR preview sandbox manager.
 *
 * Usage:
 *   node cloud/blaxel_pr_sandbox.mjs --mode=up   --pr=12 --repo=OmkarKovvali/hinditutor --sha=<commit>
 *   node cloud/blaxel_pr_sandbox.mjs --mode=down --pr=12
 *
 * Auth:
 *   - Locally: reuses `bl login` OAuth credentials from ~/.blaxel/config.yaml
 *   - In CI:   uses BL_CLIENT_CREDENTIALS + BL_WORKSPACE (or BL_API_KEY)
 */
import { SandboxInstance } from "@blaxel/core";

function arg(name, fallback = "") {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const mode = arg("mode");
const pr = arg("pr");
const repo = arg("repo", "OmkarKovvali/hinditutor");
const sha = arg("sha", "main");

if (!mode || !pr || !/^\d+$/.test(pr)) {
  console.error("Usage: --mode=up|down --pr=<number> [--repo=owner/repo] [--sha=<ref>]");
  process.exit(1);
}

const sandboxName = `hinditutor-pr-${pr}`;

if (mode === "down") {
  try {
    await SandboxInstance.delete(sandboxName);
    console.log(`Deleted Blaxel sandbox: ${sandboxName}`);
  } catch (err) {
    console.log(`Sandbox ${sandboxName} already absent or deleted (${err?.message || err})`);
  }
  process.exit(0);
}

if (mode === "up") {
  const sandbox = await SandboxInstance.createIfNotExists({
    name: sandboxName,
    image: "blaxel/node:latest",
    region: process.env.BL_REGION || "us-pdx-1",
    memory: 4096,
    ports: [{ target: 3001, protocol: "HTTP" }],
    ttl: "24h",
  });

  const envFileLines = [
    process.env.SARVAM_API_KEY ? `SARVAM_API_KEY=${process.env.SARVAM_API_KEY}` : "",
    process.env.ANTHROPIC_API_KEY ? `ANTHROPIC_API_KEY=${process.env.ANTHROPIC_API_KEY}` : "",
    "VOICE_RELAY_PORT=3001",
    "NODE_ENV=production",
  ].filter(Boolean);

  const setupCmd = [
    "rm -rf /app && mkdir -p /app",
    `git clone --depth=1 https://github.com/${repo}.git /app`,
    `cd /app && git fetch origin ${sha} --depth=1 && git checkout FETCH_HEAD`,
    "rm -f /app/package-lock.json && cd /app && npm install --no-audit --no-fund --no-package-lock && npm run build",
  ].join(" && ");

  const setup = await sandbox.process.exec({
    name: "setup-pr",
    command: setupCmd,
    waitForCompletion: true,
    timeout: 300,
  });

  if (setup.exitCode && setup.exitCode !== 0) {
    console.error("Sandbox setup failed:", setup.logs);
    process.exit(1);
  }

  await sandbox.fs.write("/app/.env.local", envFileLines.join("\n") + "\n");

  await sandbox.process.exec({
    name: "vaani-preview-server",
    command: "cd /app && npm run start --workspace=@hinditutor/voice-relay",
    waitForPorts: [3001],
  });

  const preview = await sandbox.previews.createIfNotExists({
    metadata: { name: "vaani-pr-preview" },
    spec: { port: 3001, public: true },
  });

  const url = preview.spec?.url;
  if (!url) {
    console.error("Failed to obtain Blaxel preview URL.");
    process.exit(1);
  }
  console.log(`PREVIEW_URL=${url}`);
  process.exit(0);
}

console.error(`Unknown --mode=${mode}`);
process.exit(1);
