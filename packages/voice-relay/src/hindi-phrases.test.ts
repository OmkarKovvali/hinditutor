import { describe, expect, it } from "vitest";
import {
  devanagariToHinglish,
  extractTargetHindiPhrases,
} from "./hindi-phrases.js";

describe("extractTargetHindiPhrases", () => {
  it("extracts full Hindi target sentence from a bilingual coaching reply and ignores tiny fragments", () => {
    const reply =
      'You\'re right, I cut you off. First chunk: मैं 21 दिसंबर को सैन फ्रांसिस्को छोड़ रहा हूँ। That means "I\'m leaving San Francisco on December 21st." The हूँ is the male-speaker ending, like in मैं कर सकता हूँ. Can you say that one for me?';

    const phrases = extractTargetHindiPhrases(reply);
    expect(phrases.length).toBeGreaterThanOrEqual(1);
    expect(phrases[0].devanagari).toBe("मैं 21 दिसंबर को सैन फ्रांसिस्को छोड़ रहा हूँ।");
    expect(phrases[0].hinglish.toLowerCase()).toContain("21");
    expect(phrases.every((p) => p.devanagari !== "हूँ")).toBe(true);
  });

  it("extracts long multi-clause Hindi sentences cleanly without English leakage", () => {
    const reply =
      'Here\'s the full thing, clean: मैं 21 दिसंबर को सैन फ्रांसिस्को छोड़ रहा हूँ और मैं 11 जनवरी को जॉर्जिया टेक में पढ़ाई शुरू करूँगा। It means "I\'m leaving San Francisco on December 21st, and I\'ll start school at Georgia Tech on January 11th." Say that full line once, slowly.';

    const phrases = extractTargetHindiPhrases(reply);
    expect(phrases).toHaveLength(1);
    expect(phrases[0].devanagari).toBe(
      "मैं 21 दिसंबर को सैन फ्रांसिस्को छोड़ रहा हूँ और मैं 11 जनवरी को जॉर्जिया टेक में पढ़ाई शुरू करूँगा।"
    );
    expect(phrases[0].hinglish).not.toMatch(/leaving|school/i);
  });

  it("returns at most 2 distinct target phrases and transliterates Devanagari cleanly", () => {
    const reply =
      'Try these two: अच्छा खाना कहाँ मिलेगा? And for coffee: अच्छी कॉफ़ी कहाँ मिलेगी?';
    const phrases = extractTargetHindiPhrases(reply);
    expect(phrases).toHaveLength(2);
    expect(phrases[0].devanagari).toBe("अच्छा खाना कहाँ मिलेगा?");
    expect(phrases[1].devanagari).toBe("अच्छी कॉफ़ी कहाँ मिलेगी?");

    const translit = devanagariToHinglish("मुझे अच्छी चाय चाहिए।");
    expect(translit.toLowerCase()).toContain("mujhe");
    expect(translit.toLowerCase()).toContain("chay");
  });
});
