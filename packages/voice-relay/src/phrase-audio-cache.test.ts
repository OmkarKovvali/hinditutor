import { describe, expect, it, vi } from "vitest";
import { PhraseAudioCache } from "./phrase-audio-cache.js";

describe("PhraseAudioCache", () => {
  it("synthesizes once per unique phrase and serves subsequent replays from cache", async () => {
    const synth = vi.fn(async (text: string) => Buffer.from(`wav:${text}`));
    const cache = new PhraseAudioCache(synth, 10);

    const first = await cache.getOrCreate("मैं 21 दिसंबर को छोड़ रहा हूँ।", "priya");
    const second = await cache.getOrCreate("  मैं 21 दिसंबर को छोड़ रहा हूँ। ", "priya");

    expect(first.toString()).toBe("wav:मैं 21 दिसंबर को छोड़ रहा हूँ।");
    expect(second.equals(first)).toBe(true);
    expect(synth).toHaveBeenCalledTimes(1);
  });

  it("evicts oldest entry when exceeding maxEntries", async () => {
    const synth = vi.fn(async (text: string) => Buffer.from(text));
    const cache = new PhraseAudioCache(synth, 2);

    await cache.getOrCreate("एक", "priya");
    await cache.getOrCreate("दो", "priya");
    await cache.getOrCreate("तीन", "priya");
    await cache.getOrCreate("एक", "priya");

    expect(synth).toHaveBeenCalledTimes(4);
  });
});
