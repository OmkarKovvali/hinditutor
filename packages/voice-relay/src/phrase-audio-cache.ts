export type PhraseSynthesizer = (
  text: string,
  speaker: string
) => Promise<Buffer>;

/**
 * Bounded in-memory WAV cache for target Hindi phrase clips.
 * Synthesizes each phrase once via Sarvam TTS and serves all replays instantaneously.
 */
export class PhraseAudioCache {
  private readonly cache = new Map<string, Buffer>();
  private readonly inflight = new Map<string, Promise<Buffer>>();

  constructor(
    private readonly synthesize: PhraseSynthesizer,
    private readonly maxEntries = 100
  ) {}

  async getOrCreate(rawText: string, speaker: string): Promise<Buffer> {
    const text = rawText.trim();
    const key = `${speaker}::${text}`;
    const hit = this.cache.get(key);
    if (hit) {
      // Refresh insertion order (LRU)
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }

    const pending = this.inflight.get(key);
    if (pending) return pending;

    const promise = this.synthesize(text, speaker)
      .then((buf) => {
        this.inflight.delete(key);
        this.cache.set(key, buf);
        if (this.cache.size > this.maxEntries) {
          const oldest = this.cache.keys().next().value;
          if (oldest !== undefined) this.cache.delete(oldest);
        }
        return buf;
      })
      .catch((err) => {
        this.inflight.delete(key);
        throw err;
      });

    this.inflight.set(key, promise);
    return promise;
  }
}

export async function synthesizeSarvamPhraseWav(
  text: string,
  speaker: string,
  model: string,
  apiKey: string
): Promise<Buffer> {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": apiKey,
    },
    body: JSON.stringify({
      text: text.slice(0, 500),
      target_language_code: "hi-IN",
      model,
      speaker,
      pace: 1.0,
    }),
  });
  if (!res.ok) {
    throw new Error(`Sarvam TTS failed (${res.status})`);
  }
  const data = (await res.json()) as { audios?: string[] };
  const b64 = data.audios?.[0];
  if (!b64) {
    throw new Error("Sarvam TTS returned empty audio");
  }
  return Buffer.from(b64, "base64");
}
