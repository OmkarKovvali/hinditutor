import { describe, expect, it } from "vitest";
import {
  formatMochiCardContent,
  parseMochiCardSnapshot,
} from "./mochi.js";

describe("mochi card formatting & review parsing", () => {
  it("formats a clean treadmill-ready card with English front and Hinglish+Devanagari back", () => {
    const content = formatMochiCardContent({
      front: "Where can I find good coffee?",
      devanagari: "अच्छी कॉफ़ी कहाँ मिलेगी?",
      hinglish: "Achhi coffee kahaan milegi?",
      note: "कॉफ़ी ends in -ee sound → feminine → अच्छी + मिलेगी",
      category: "gender-chunk",
    });

    expect(content).toContain("Where can I find good coffee?");
    expect(content).toContain("\n---\n");
    expect(content).toContain("**Achhi coffee kahaan milegi?**");
    expect(content).toContain("अच्छी कॉफ़ी कहाँ मिलेगी?");
    expect(content).toContain("feminine");
  });

  it("extracts front, back summary, and latest review result from a raw Mochi card", () => {
    const snapshot = parseMochiCardSnapshot({
      id: "card-123",
      content:
        "Can you help?\n\n---\n\n# क्या आप मदद कर सकते हैं?\n**Kya aap madad kar sakte hain?**\n\nWith आप, always use सकते हैं.",
      tags: ["pronoun-frame"],
      reviews: [
        { date: { date: "2026-12-09T10:00:00Z" }, "remembered?": false },
        { date: { date: "2026-12-10T08:00:00Z" }, "remembered?": true },
      ],
    });

    expect(snapshot.cardId).toBe("card-123");
    expect(snapshot.front).toBe("Can you help?");
    expect(snapshot.backSummary).toContain("क्या आप मदद कर सकते हैं?");
    expect(snapshot.reviewCount).toBe(2);
    expect(snapshot.lastRemembered).toBe(true);
    expect(snapshot.lastReviewedAt).toBe("2026-12-10T08:00:00Z");
  });
});
