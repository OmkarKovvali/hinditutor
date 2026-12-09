import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseTicketFrontmatter } from "../scripts/check-owned-paths.mjs";

const TICKETS_DIR = path.resolve(process.cwd(), "tickets");

export function selectNextWave(ticketsDir = TICKETS_DIR) {
  if (!fs.existsSync(ticketsDir)) return [];
  const files = fs
    .readdirSync(ticketsDir)
    .filter((f) => /^T\d+.*\.md$/i.test(f))
    .sort();

  const records = files.map((file) => {
    const fullPath = path.join(ticketsDir, file);
    const meta = parseTicketFrontmatter(fs.readFileSync(fullPath, "utf8"));
    return {
      file: `tickets/${file}`,
      id: meta.id || file.replace(/\.md$/, ""),
      status: meta.status || "ready",
      dependsOn: meta.depends_on || [],
      ownedPaths: meta.owned_paths || [],
    };
  });

  const doneIds = new Set(
    records.filter((r) => r.status === "done").map((r) => r.id)
  );

  return records.filter(
    (r) =>
      r.status === "ready" && r.dependsOn.every((dep) => doneIds.has(dep))
  );
}

async function notifyPhone(text) {
  const webhook = process.env.NOTIFY_WEBHOOK_URL;
  const tgToken = process.env.TELEGRAM_BOT_TOKEN;
  const tgChat = process.env.TELEGRAM_CHAT_ID;

  if (tgToken && tgChat) {
    await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: tgChat, text }),
    }).catch(() => {});
  }
  if (webhook) {
    await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    }).catch(() => {});
  }
}

// CLI mode: node cloud/wave_runner.mjs [--dry-run] [--cli claude|codex]
if (process.argv[1] && process.argv[1].endsWith("wave_runner.mjs")) {
  const dryRun = process.argv.includes("--dry-run");
  const cliIdx = process.argv.indexOf("--cli");
  const cli = cliIdx !== -1 ? process.argv[cliIdx + 1] : "claude";

  const wave = selectNextWave();
  if (wave.length === 0) {
    console.log("No ready tickets with satisfied dependencies.");
    process.exit(0);
  }

  console.log(`Next wave (${wave.length} ticket(s)):`);
  for (const t of wave) {
    console.log(`  - ${t.id} (${t.file}) owns [${t.ownedPaths.join(", ") || "*"}]`);
  }

  if (dryRun) process.exit(0);

  const ticketArg = wave.map((w) => w.file).join(",");
  const res = spawnSync(
    "modal",
    ["run", "cloud/modal_worker.py", "--tickets", ticketArg, "--cli", cli],
    { stdio: "inherit" }
  );

  await notifyPhone(
    res.status === 0
      ? `✅ HindiTutor wave finished (${wave.map((w) => w.id).join(", ")}). Check GitHub PRs!`
      : `⚠️ HindiTutor wave exited with code ${res.status} (${wave.map((w) => w.id).join(", ")}).`
  );
  process.exit(res.status ?? 1);
}
