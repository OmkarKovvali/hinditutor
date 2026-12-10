import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_LEARNER_MEMORY,
  LearnerMemory,
  LearnerMemorySchema,
} from "@hinditutor/contracts";
import { resolveDataDir } from "./session-store.js";

export function loadLearnerMemory(
  dataDir = resolveDataDir()
): LearnerMemory {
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

export function saveLearnerMemory(
  patch: Partial<LearnerMemory>,
  dataDir = resolveDataDir()
): LearnerMemory {
  fs.mkdirSync(dataDir, { recursive: true });
  const current = loadLearnerMemory(dataDir);
  const next = LearnerMemorySchema.parse({
    ...current,
    ...patch,
    lastSyncedAt: new Date().toISOString(),
  });
  fs.writeFileSync(
    path.join(dataDir, "learner-memory.json"),
    JSON.stringify(next, null, 2),
    "utf8"
  );
  return next;
}
