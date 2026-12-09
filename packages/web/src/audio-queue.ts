/**
 * Gapless Web Audio API player for streaming Sarvam Bulbul WS `linear16` PCM chunks
 * (plus WAV/MP3 fallback via decodeAudioData).
 *
 * Call `.unlock()` synchronously inside the user's "Start Call" click/Spacebar gesture
 * so Chrome/Safari autoplay policies never mute playback.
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

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  enqueue(audioBase64: string, mimeType: string): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    const gen = this.generation;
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
      this.scheduleBuffer(buffer, gen);
      return;
    }

    // Fallback for standalone WAV / MP3 chunks (e.g. REST fallback)
    const copy = new Uint8Array(bytes).buffer;
    void ctx
      .decodeAudioData(copy)
      .then((buffer) => {
        if (gen === this.generation) {
          this.scheduleBuffer(buffer, gen);
        }
      })
      .catch(() => {
        // ignore undecodable chunk
      });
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

  private scheduleBuffer(buffer: AudioBuffer, gen: number): void {
    const ctx = this.ctx;
    if (!ctx || gen !== this.generation) return;

    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextStartTime);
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
