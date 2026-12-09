import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  getCallBrief,
  getLatestSession,
  listSessions,
  setCallBrief,
} from "./data-io.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hinditutor-mcp-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("mcp data-io", () => {
  it("writes and reads CallBrief for steering live voice calls", () => {
    const dir = makeTempDir();
    setCallBrief(
      {
        title: "Ordering Street Food",
        level: "intermediate",
        focusMistakes: ["Use चाहिए instead of चाहता हूँ for polite requests"],
        vocabulary: ["तीखा", "हल्का मसाला"],
        speaker: "shubh",
      },
      dir
    );

    const brief = getCallBrief(dir);
    expect(brief.title).toBe("Ordering Street Food");
    expect(brief.speaker).toBe("shubh");
    expect(brief.vocabulary).toContain("तीखा");
  });

  it("reads the latest JSONL voice session written by voice-relay", () => {
    const dir = makeTempDir();
    const sessionsDir = path.join(dir, "sessions");
    fs.mkdirSync(sessionsDir, { recursive: true });
    fs.writeFileSync(
      path.join(sessionsDir, "call-test-1.jsonl"),
      [
        JSON.stringify({
          _meta: true,
          sessionId: "call-test-1",
          briefTitle: "Chai Chat",
          startedAt: "2026-12-08T12:00:00.000Z",
        }),
        JSON.stringify({
          id: "u-1",
          sessionId: "call-test-1",
          role: "user",
          text: "आज मौसम बहुत अच्छा है।",
          timestamp: "2026-12-08T12:00:02.000Z",
        }),
      ].join("\n") + "\n",
      "utf8"
    );

    const sessions = listSessions(5, dir);
    expect(sessions).toHaveLength(1);
    const latest = getLatestSession(dir);
    expect(latest?.briefTitle).toBe("Chai Chat");
    expect(latest?.turns).toHaveLength(1);
    expect(latest?.turns[0].text).toBe("आज मौसम बहुत अच्छा है।");
  });
});
