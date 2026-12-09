import { describe, expect, it } from "vitest";
import { ClauseChunker, sanitizeForSpeech } from "./clause-chunker.js";

describe("ClauseChunker", () => {
  it("splits Hindi sentences on danda and question marks incrementally", () => {
    const chunker = new ClauseChunker();
    const emitted: string[] = [];

    for (const token of [
      "अरे यार, ",
      "कैसे हो? ",
      "आजकल काम ",
      "कैसा चल रहा है।",
    ]) {
      emitted.push(...chunker.push(token));
    }
    const tail = chunker.flush();
    if (tail) emitted.push(tail);

    expect(emitted).toEqual([
      "अरे यार, कैसे हो?",
      "आजकल काम कैसा चल रहा है।",
    ]);
  });

  it("splits early on first comma for fast time-to-first-audio", () => {
    const chunker = new ClauseChunker();
    const emitted = chunker.push(
      "इसके लिए बोलो—मैं ट्रैफ़िक में फँस गया था, अब एक बार बोल के देखो!"
    );
    const tail = chunker.flush();
    if (tail) emitted.push(tail);

    expect(emitted.length).toBeGreaterThanOrEqual(2);
    expect(emitted[0]).toContain("ट्रैफ़िक");
  });

  it("strips stray markdown tokens before speaking", () => {
    expect(sanitizeForSpeech("**बढ़िया!** `ट्रैफ़िक` में")).toBe(
      "बढ़िया! ट्रैफ़िक में"
    );
  });
});
