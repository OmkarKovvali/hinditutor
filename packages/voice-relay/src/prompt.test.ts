import { describe, expect, it } from "vitest";
import { CallBriefSchema } from "@hinditutor/contracts";
import { buildVoiceSystemPrompt } from "./prompt.js";

describe("buildVoiceSystemPrompt", () => {
  it("injects learner focusMistakes, vocabulary, and extraInstructions", () => {
    const brief = CallBriefSchema.parse({
      title: "Telugu -> Hindi Sprint",
      level: "bridge",
      focusMistakes: ["Use मैंने खाया instead of मैं खाना"],
      vocabulary: ["अच्छी कॉफ़ी कहाँ मिलेगी?"],
      extraInstructions: "Leverage Telugu SOV transfer.",
    });

    const prompt = buildVoiceSystemPrompt(brief);
    expect(prompt).toContain("Telugu -> Hindi Sprint");
    expect(prompt).toContain("Use मैंने खाया instead of मैं खाना");
    expect(prompt).toContain("अच्छी कॉफ़ी कहाँ मिलेगी?");
    expect(prompt).toContain("Leverage Telugu SOV transfer.");
  });

  it("enforces spoken-only output and English explanations at bridge level", () => {
    const brief = CallBriefSchema.parse({ level: "bridge" });
    const prompt = buildVoiceSystemPrompt(brief);
    expect(prompt).toContain("NO markdown");
    expect(prompt).toContain("English gloss");
    expect(prompt).toContain("Devanagari");
  });
});
