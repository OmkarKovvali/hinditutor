import WebSocket from "ws";
import { TtsModel } from "@hinditutor/contracts";

export interface BulbulStreamOptions {
  apiKey: string;
  model: TtsModel;
  speaker: string;
  pace: number;
  onAudioChunk: (audioBase64: string, mimeType: string) => void;
  onError?: (err: Error) => void;
}

/**
 * Persistent WebSocket stream to Sarvam Bulbul TTS (`wss://api.sarvam.ai/text-to-speech/ws`).
 * Sends `config` once on open, accepts incremental `text` clauses, emits audio chunks
 * as soon as they arrive (~200ms TTFA), and supports instant `.abort()` on barge-in.
 * Automatically falls back to REST per-clause synthesis if the WS handshake fails.
 */
export class BulbulWsSession {
  private ws: WebSocket | null = null;
  private readyPromise: Promise<boolean>;
  private aborted = false;
  private fallbackMode = false;
  private restQueue: Promise<void> = Promise.resolve();
  private completionResolver: (() => void) | null = null;
  private completionPromise: Promise<void>;
  private lastAudioAtMs = 0;

  constructor(private readonly opts: BulbulStreamOptions) {
    this.completionPromise = new Promise((resolve) => {
      this.completionResolver = resolve;
    });
    this.readyPromise = this.connect();
  }

  private connect(): Promise<boolean> {
    return new Promise((resolve) => {
      const url = `wss://api.sarvam.ai/text-to-speech/ws?model=${encodeURIComponent(
        this.opts.model
      )}&send_completion_event=true`;

      const ws = new WebSocket(url, {
        headers: {
          "Api-Subscription-Key": this.opts.apiKey,
        },
      });
      this.ws = ws;

      const timeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          this.fallbackMode = true;
          try {
            ws.terminate();
          } catch {
            // ignore
          }
          resolve(false);
        }
      }, 3500);

      ws.on("open", () => {
        clearTimeout(timeout);
        if (this.aborted) {
          ws.close();
          resolve(false);
          return;
        }
        ws.send(
          JSON.stringify({
            type: "config",
            data: {
              target_language_code: "hi-IN",
              speaker: this.opts.speaker,
              output_audio_codec: "linear16",
              speech_sample_rate: 24000,
              min_buffer_size: 30,
              pace: Math.min(2.0, Math.max(0.5, this.opts.pace)),
            },
          })
        );
        resolve(true);
      });

      ws.on("message", (raw) => {
        if (this.aborted) return;
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            data?: { audio?: string; event_type?: string; message?: string };
          };
          if (msg.type === "audio" && msg.data?.audio) {
            this.lastAudioAtMs = Date.now();
            this.opts.onAudioChunk(msg.data.audio, "audio/pcm;rate=24000");
          } else if (msg.type === "event" && msg.data?.event_type === "final") {
            this.finish();
          } else if (msg.type === "error") {
            this.opts.onError?.(
              new Error(msg.data?.message || "Sarvam Bulbul WS error")
            );
            this.finish();
          }
        } catch {
          // ignore non-JSON frame
        }
      });

      ws.on("error", () => {
        clearTimeout(timeout);
        if (!this.aborted) {
          this.fallbackMode = true;
        }
        resolve(false);
      });

      ws.on("close", () => {
        clearTimeout(timeout);
        this.finish();
      });
    });
  }

  async sendText(text: string): Promise<void> {
    if (this.aborted || !text.trim()) return;
    const wsOk = await this.readyPromise;
    if (this.aborted) return;

    if (wsOk && !this.fallbackMode && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "text",
          data: { text },
        })
      );
      return;
    }

    // Automatic REST fallback (queued in order) if WS unavailable
    this.restQueue = this.restQueue.then(() => this.synthesizeRestClause(text));
  }

  async flushAndWait(): Promise<void> {
    if (this.aborted) return;
    const wsOk = await this.readyPromise;
    if (this.aborted) return;

    if (wsOk && !this.fallbackMode && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "flush" }));
      // Wait for completion event, only timing out if audio stream goes idle for >10s (never cut off long active replies!)
      const idleTimeout = new Promise<void>((resolve) => {
        const check = setInterval(() => {
          const ref = this.lastAudioAtMs || Date.now();
          if (this.aborted || Date.now() - ref > 10000) {
            clearInterval(check);
            resolve();
          }
        }, 500);
        void this.completionPromise.then(() => clearInterval(check));
      });
      this.lastAudioAtMs = Date.now();
      await Promise.race([this.completionPromise, idleTimeout]);
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      return;
    }

    await this.restQueue;
    this.finish();
  }

  abort(): void {
    this.aborted = true;
    try {
      this.ws?.terminate();
    } catch {
      // ignore
    }
    this.finish();
  }

  private finish(): void {
    if (this.completionResolver) {
      const r = this.completionResolver;
      this.completionResolver = null;
      r();
    }
  }

  private async synthesizeRestClause(text: string): Promise<void> {
    if (this.aborted) return;
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": this.opts.apiKey,
      },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        target_language_code: "hi-IN",
        model: this.opts.model,
        speaker: this.opts.speaker,
        pace: Math.min(2.0, Math.max(0.5, this.opts.pace)),
      }),
    });
    if (!res.ok || this.aborted) return;
    const data = (await res.json()) as { audios?: string[] };
    const wav = data.audios?.[0];
    if (wav && !this.aborted) {
      this.opts.onAudioChunk(wav, "audio/wav");
    }
  }
}
