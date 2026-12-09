/**
 * Gapless Web Audio API player for streaming Sarvam Bulbul WS `linear16` PCM chunks
 * (plus WAV/MP3 fallback via decodeAudioData).
 *
 * Awaits `ctx.resume()` before scheduling every buffer so macOS audio route switches
 * (e.g. after getUserMedia activates the mic / AirPods HFP) never leave playback muted.
 */
export class StreamingAudioQueue {
  private ctx: AudioContext | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private generation = 0;
  private playing = false;
  private onPlaybackChange?: (isPlaying: boolean) => void;

  constructor(onPlaybackChange?: (isPlaying: boolean) => void) {
    this.onPlaybackChange = onPlaybackChange;
  }

  async unlock(): Promise<AudioContext> {
    if (!this.ctx || this.ctx.state === "closed") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state !== "running") {
      try {
        await this.ctx.resume();
      } catch {
        // ignore if called outside user gesture
      }
    }
    return this.ctx;
  }

  /** Play a short pleasant chime to verify speakers & AudioContext are unlocked. */
  async playTestChime(): Promise<string> {
    const ctx = await this.unlock();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.14); // E5
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    return ctx.state;
  }

  enqueue(audioBase64: string, mimeType: string): void {
    const gen = this.generation;
    void this.enqueueAsync(audioBase64, mimeType, gen);
  }

  private async enqueueAsync(
    audioBase64: string,
    mimeType: string,
    gen: number
  ): Promise<void> {
    const ctx = await this.unlock();
    if (gen !== this.generation) return;

    const bytes = base64ToUint8Array(audioBase64);

    if (mimeType.startsWith("audio/pcm")) {
      const rateMatch = mimeType.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      const sampleCount = Math.floor(bytes.byteLength / 2);
      if (sampleCount === 0) return;

      const view = new DataView(
        bytes.buffer,
        bytes.byteOffset,
        sampleCount * 2
      );
      const buffer = ctx.createBuffer(1, sampleCount, sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        channel[i] = view.getInt16(i * 2, true) / 32768;
      }
      this.scheduleBuffer(ctx, buffer, gen);
      return;
    }

    // Fallback for standalone WAV / MP3 chunks (e.g. REST fallback)
    const copy = new Uint8Array(bytes).buffer;
    try {
      const buffer = await ctx.decodeAudioData(copy);
      if (gen === this.generation) {
        this.scheduleBuffer(ctx, buffer, gen);
      }
    } catch {
      // ignore undecodable chunk
    }
  }

  stopAndClear(): void {
    this.generation += 1;
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    if (this.playing) {
      this.playing = false;
      this.onPlaybackChange?.(false);
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  private scheduleBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    gen: number
  ): void {
    if (gen !== this.generation) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.025, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;

    this.activeSources.add(src);
    if (!this.playing) {
      this.playing = true;
      this.onPlaybackChange?.(true);
    }

    src.onended = () => {
      this.activeSources.delete(src);
      src.disconnect();
      if (this.activeSources.size === 0 && this.playing) {
        this.playing = false;
        this.onPlaybackChange?.(false);
      }
    };

    src.start(startAt);
  }
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
