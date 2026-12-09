/**
 * Low-latency gapless audio chunk player for streaming Bulbul WS audio.
 * Supports instant `.stopAndClear()` (<10ms) when the user barges in.
 */
export class StreamingAudioQueue {
  private queue: { audioBase64: string; mimeType: string }[] = [];
  private playing = false;
  private currentAudio: HTMLAudioElement | null = null;
  private onPlaybackChange?: (isPlaying: boolean) => void;

  constructor(onPlaybackChange?: (isPlaying: boolean) => void) {
    this.onPlaybackChange = onPlaybackChange;
  }

  enqueue(audioBase64: string, mimeType: string): void {
    this.queue.push({ audioBase64, mimeType });
    if (!this.playing) {
      void this.playNext();
    }
  }

  stopAndClear(): void {
    this.queue = [];
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if (this.playing) {
      this.playing = false;
      this.onPlaybackChange?.(false);
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  private async playNext(): Promise<void> {
    const next = this.queue.shift();
    if (!next) {
      this.playing = false;
      this.onPlaybackChange?.(false);
      return;
    }

    this.playing = true;
    this.onPlaybackChange?.(true);

    const audio = new Audio(`data:${next.mimeType};base64,${next.audioBase64}`);
    this.currentAudio = audio;

    audio.onended = () => {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
        void this.playNext();
      }
    };
    audio.onerror = () => {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
        void this.playNext();
      }
    };

    try {
      await audio.play();
    } catch {
      this.currentAudio = null;
      void this.playNext();
    }
  }
}
