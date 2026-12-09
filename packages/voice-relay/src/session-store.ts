import fs from "node:fs";
import path from "node:path";
import {
  CallBrief,
  CallBriefSchema,
  DEFAULT_CALL_BRIEF,
  SessionSummary,
  TranscriptTurn,
  TranscriptTurnSchema,
} from "@hinditutor/contracts";

export function resolveDataDir(): string {
  if (process.env.HINDITUTOR_DATA_DIR) {
    return path.resolve(process.env.HINDITUTOR_DATA_DIR);
  }
  // Repo root is two levels up from packages/voice-relay
  return path.resolve(process.cwd(), "../../data");
}

function ensureDirs(dataDir: string): string {
  const sessionsDir = path.join(dataDir, "sessions");
  fs.mkdirSync(sessionsDir, { recursive: true });
  return sessionsDir;
}

export function loadCallBrief(dataDir = resolveDataDir()): CallBrief {
  const filePath = path.join(dataDir, "call-brief.json");
  if (!fs.existsSync(filePath)) return DEFAULT_CALL_BRIEF;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return CallBriefSchema.parse(raw);
  } catch {
    return DEFAULT_CALL_BRIEF;
  }
}

export function saveCallBrief(
  brief: Partial<CallBrief>,
  dataDir = resolveDataDir()
): CallBrief {
  ensureDirs(dataDir);
  const current = loadCallBrief(dataDir);
  const merged = CallBriefSchema.parse({
    ...current,
    ...brief,
    updatedAt: new Date().toISOString(),
  });
  fs.writeFileSync(
    path.join(dataDir, "call-brief.json"),
    JSON.stringify(merged, null, 2),
    "utf8"
  );
  return merged;
}

export function appendSessionTurn(
  turn: TranscriptTurn,
  briefTitle: string,
  dataDir = resolveDataDir()
): void {
  const sessionsDir = ensureDirs(dataDir);
  const valid = TranscriptTurnSchema.parse(turn);
  const sessionFile = path.join(sessionsDir, `${valid.sessionId}.jsonl`);

  if (!fs.existsSync(sessionFile)) {
    const header = JSON.stringify({
      _meta: true,
      sessionId: valid.sessionId,
      briefTitle,
      startedAt: valid.timestamp,
    });
    fs.appendFileSync(sessionFile, header + "\n", "utf8");
  }

  fs.appendFileSync(sessionFile, JSON.stringify(valid) + "\n", "utf8");
}

export function readSessionTurns(
  sessionId: string,
  dataDir = resolveDataDir()
): { briefTitle: string; startedAt: string; turns: TranscriptTurn[] } {
  const sessionFile = path.join(dataDir, "sessions", `${sessionId}.jsonl`);
  if (!fs.existsSync(sessionFile)) {
    return { briefTitle: "Everyday Hindi Practice", startedAt: "", turns: [] };
  }

  const lines = fs
    .readFileSync(sessionFile, "utf8")
    .split("\n")
    .filter(Boolean);

  let briefTitle = "Everyday Hindi Practice";
  let startedAt = "";
  const turns: TranscriptTurn[] = [];

  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj._meta) {
        briefTitle = obj.briefTitle || briefTitle;
        startedAt = obj.startedAt || startedAt;
      } else {
        turns.push(TranscriptTurnSchema.parse(obj));
      }
    } catch {
      // skip malformed line
    }
  }

  return { briefTitle, startedAt, turns };
}

export function listSessions(
  limit = 10,
  dataDir = resolveDataDir()
): SessionSummary[] {
  const sessionsDir = path.join(dataDir, "sessions");
  if (!fs.existsSync(sessionsDir)) return [];

  const files = fs
    .readdirSync(sessionsDir)
    .filter((f) => f.endsWith(".jsonl"))
    .map((f) => ({
      id: f.replace(/\.jsonl$/, ""),
      mtime: fs.statSync(path.join(sessionsDir, f)).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit);

  return files.map(({ id }) => {
    const { briefTitle, startedAt, turns } = readSessionTurns(id, dataDir);
    const last = turns[turns.length - 1];
    return {
      sessionId: id,
      briefTitle,
      startedAt: startedAt || last?.timestamp || "",
      updatedAt: last?.timestamp || startedAt || "",
      turnCount: turns.length,
      lastLine: last?.text || "",
    };
  });
}
