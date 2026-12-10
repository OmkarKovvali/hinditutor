import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CallBriefSchema } from "@hinditutor/contracts";
import { loadLearnerMemory, saveLearnerMemory } from "./memory-store.js";
import { buildVoiceSystemPrompt } from "./prompt.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hinditutor-mem-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("learner-memory & cross-call continuity", () => {
  it("persists and reloads LearnerMemory cleanly", () => {
    const dir = makeTempDir();
    saveLearnerMemory(
      {
        lastSessionId: "call-1",
        lastSessionSummary: "Practiced अच्छी कॉफ़ी कहाँ मिलेगी? and polite requests.",
        weakChunks: ["क्या आप मदद कर सकते हैं?"],
        masteredChunks: ["मुझे अच्छी चाय चाहिए"],
      },
      dir
    );

    const loaded = loadLearnerMemory(dir);
    expect(loaded.lastSessionId).toBe("call-1");
    expect(loaded.lastSessionSummary).toContain("अच्छी कॉफ़ी");
    expect(loaded.weakChunks).toContain("क्या आप मदद कर सकते हैं?");
  });

  it("injects last session summary, recent turns, and Mochi review state into voice prompt", () => {
    const brief = CallBriefSchema.parse({ level: "bridge" });
    const memory = {
      mochiDeckName: "Vaani · Spoken Hindi",
      lastSessionSummary: "Worked on polite requests and feminine coffee/tea chunks.",
      masteredChunks: ["मुझे अच्छी चाय चाहिए"],
      weakChunks: ["क्या आप मदद कर सकते हैं?"],
      mochiCards: [
        {
          cardId: "c1",
          front: "I need to shower",
          backSummary: "मुझे नहाना है",
          tags: ["verb-chunk"],
          reviewCount: 2,
          lastRemembered: false,
          lastReviewedAt: "2026-12-10T09:00:00Z",
        },
      ],
    };

    const prompt = buildVoiceSystemPrompt(brief, {
      memory,
      previousTurns: [
        { role: "user", text: "क्या आप मदद कर सकते हैं?" },
        { role: "assistant", text: "Great! Next let's add मुझे ढूँढने में." },
      ],
    });

    expect(prompt).toContain("Worked on polite requests");
    expect(prompt).toContain("I need to shower");
    expect(prompt).toContain("continue from where we left off");
    expect(prompt).toContain("मुझे ढूँढने में");
  });
});
