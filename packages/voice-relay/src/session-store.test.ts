import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  appendSessionTurn,
  listSessions,
  loadCallBrief,
  readSessionTurns,
  saveCallBrief,
} from "./session-store.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hinditutor-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("session-store", () => {
  it("saves and reloads agent CallBrief cleanly", () => {
    const dir = makeTempDir();
    const saved = saveCallBrief(
      {
        title: "Delhi Chai Catch-up",
        level: "bridge",
        focusMistakes: ["Use गई थी instead of गया थी for feminine past tense"],
        speaker: "rohan",
        pace: 0.9,
      },
      dir
    );

    const loaded = loadCallBrief(dir);
    expect(loaded.title).toBe("Delhi Chai Catch-up");
    expect(loaded.speaker).toBe("rohan");
    expect(loaded.focusMistakes).toHaveLength(1);
    expect(saved.updatedAt).toBeTruthy();
  });

  it("appends turns to JSONL and exposes them via listSessions + readSessionTurns", () => {
    const dir = makeTempDir();
    appendSessionTurn(
      {
        id: "u-1",
        sessionId: "call-abc",
        role: "user",
        text: "How do I say I was stuck in traffic?",
        timestamp: "2026-12-08T10:00:00.000Z",
      },
      "Commute Practice",
      dir
    );
    appendSessionTurn(
      {
        id: "a-1",
        sessionId: "call-abc",
        role: "assistant",
        text: "इसके लिए बोलो — मैं ट्रैफ़िक में फँस गया था। Try saying it!",
        timestamp: "2026-12-08T10:00:01.000Z",
        latencyMs: 540,
      },
      "Commute Practice",
      dir
    );

    const sessions = listSessions(5, dir);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].sessionId).toBe("call-abc");
    expect(sessions[0].turnCount).toBe(2);

    const { briefTitle, turns } = readSessionTurns("call-abc", dir);
    expect(briefTitle).toBe("Commute Practice");
    expect(turns).toHaveLength(2);
    expect(turns[1].latencyMs).toBe(540);
  });
});
