import fs from "node:fs";
import path from "node:path";
import {
  CallBrief,
  CallBriefSchema,
  DEFAULT_CALL_BRIEF,
  DEFAULT_LEARNER_MEMORY,
  LearnerMemory,
  LearnerMemorySchema,
  SessionSummary,
  TranscriptTurn,
  TranscriptTurnSchema,
} from "@hinditutor/contracts";

export function resolveDataDir(): string {
  if (process.env.HINDITUTOR_DATA_DIR) {
    return path.resolve(process.env.HINDITUTOR_DATA_DIR);
  }
  return path.resolve(process.cwd(), "../../data");
}

export function getCallBrief(dataDir = resolveDataDir()): CallBrief {
  const filePath = path.join(dataDir, "call-brief.json");
  if (!fs.existsSync(filePath)) return DEFAULT_CALL_BRIEF;
  try {
    return CallBriefSchema.parse(JSON.parse(fs.readFileSync(filePath, "utf8")));
  } catch {
    return DEFAULT_CALL_BRIEF;
  }
}

export function setCallBrief(
  patch: Partial<CallBrief>,
  dataDir = resolveDataDir()
): CallBrief {
  fs.mkdirSync(path.join(dataDir, "sessions"), { recursive: true });
  const current = getCallBrief(dataDir);
  const next = CallBriefSchema.parse({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  fs.writeFileSync(
    path.join(dataDir, "call-brief.json"),
    JSON.stringify(next, null, 2),
    "utf8"
  );
  return next;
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
    const detail = readSession(id, dataDir);
    const last = detail.turns[detail.turns.length - 1];
    return {
      sessionId: id,
      briefTitle: detail.briefTitle,
      startedAt: detail.startedAt || last?.timestamp || "",
      updatedAt: last?.timestamp || detail.startedAt || "",
      turnCount: detail.turns.length,
      lastLine: last?.text || "",
    };
  });
}

export function readSession(
  sessionId: string,
  dataDir = resolveDataDir()
): {
  sessionId: string;
  briefTitle: string;
  startedAt: string;
  turns: TranscriptTurn[];
} {
  const filePath = path.join(dataDir, "sessions", `${sessionId}.jsonl`);
  if (!fs.existsSync(filePath)) {
    return { sessionId, briefTitle: "", startedAt: "", turns: [] };
  }

  let briefTitle = "Everyday Hindi Practice";
  let startedAt = "";
  const turns: TranscriptTurn[] = [];

  for (const line of fs
    .readFileSync(filePath, "utf8")
    .split("\n")
    .filter(Boolean)) {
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

  return { sessionId, briefTitle, startedAt, turns };
}

export function getLatestSession(dataDir = resolveDataDir()) {
  const recent = listSessions(1, dataDir);
  if (recent.length === 0) return null;
  return readSession(recent[0].sessionId, dataDir);
}

export function getLearnerMemory(dataDir = resolveDataDir()): LearnerMemory {
  const filePath = path.join(dataDir, "learner-memory.json");
  if (!fs.existsSync(filePath)) return DEFAULT_LEARNER_MEMORY;
  try {
    return LearnerMemorySchema.parse(
      JSON.parse(fs.readFileSync(filePath, "utf8"))
    );
  } catch {
    return DEFAULT_LEARNER_MEMORY;
  }
}
