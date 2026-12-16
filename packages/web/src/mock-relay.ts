import {
  ClientToRelayEvent,
  DEFAULT_CALL_BRIEF,
  RelayToClientEvent,
} from "@hinditutor/contracts";

/** Generate a real 24kHz 16-bit mono PCM sine chime as base64 (zero binary files in git). */
export function makeSamplePcmBase64(durationSec = 0.45, freqHz = 440): string {
  const sampleRate = 24000;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const bytes = new Uint8Array(totalSamples * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < totalSamples; i++) {
    const env = Math.min(1, i / 400, (totalSamples - i) / 400);
    const val = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 0.22 * env;
    view.setInt16(i * 2, Math.round(val * 32767), true);
  }
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Deterministic in-browser WebSocket stand-in for zero-API-key Testing Canvas & Playwright CI.
 */
export class MockVoiceSocket {
  readyState = 0; // CONNECTING
  onopen: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  onclose: ((ev: CloseEvent) => unknown) | null = null;

  private timers: number[] = [];
  private onWireEvent?: (dir: "in" | "out", evt: unknown) => void;

  constructor(onWireEvent?: (dir: "in" | "out", evt: unknown) => void) {
    this.onWireEvent = onWireEvent;
    const t = window.setTimeout(() => {
      this.readyState = 1; // OPEN
      this.onopen?.(new Event("open"));
    }, 40);
    this.timers.push(t);
  }

  private emit(evt: RelayToClientEvent): void {
    if (this.readyState !== 1) return;
    this.onWireEvent?.("in", evt);
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(evt) }));
  }

  send(raw: string): void {
    const evt = JSON.parse(raw) as ClientToRelayEvent;
    this.onWireEvent?.("out", evt);

    if (evt.type === "start_call") {
      this.emit({
        type: "call_ready",
        sessionId: "mock-canvas-session",
        brief: { ...DEFAULT_CALL_BRIEF, title: "Mock Canvas Session" },
      });
      this.emit({ type: "state", state: "listening" });
      return;
    }

    if (evt.type === "barge_in") {
      this.clearPending();
      this.emit({ type: "barge_in_ack" });
      this.emit({ type: "state", state: "listening" });
      return;
    }

    if (evt.type === "end_call") {
      this.clearPending();
      this.emit({ type: "state", state: "idle" });
      return;
    }

    if (evt.type === "replay_phrase") {
      this.clearPending();
      const turnId = evt.turnId || `r-${Date.now()}`;
      const pcm = makeSamplePcmBase64(0.65, evt.pace && evt.pace < 0.9 ? 392 : 523);
      this.emit({ type: "state", state: "speaking" });
      this.emit({
        type: "audio_chunk",
        turnId,
        chunkIndex: 0,
        audioBase64: pcm,
        mimeType: "audio/pcm;rate=24000",
        firstAudioLatencyMs: 140,
      });
      this.timers.push(
        window.setTimeout(() => {
          this.emit({ type: "state", state: "listening" });
        }, 650)
      );
      return;
    }

    if (evt.type === "user_text" || evt.type === "user_audio") {
      const text =
        evt.type === "user_text"
          ? evt.text
          : "How do I say I was stuck in traffic?";

      if (text === "__TRIGGER_ERROR__") {
        this.emit({
          type: "error",
          message: "Simulated Sarvam network error (canvas test)",
        });
        return;
      }

      const reply = text.toLowerCase().includes("traffic")
        ? "Great question! In everyday Hindi, say — मैं ट्रैफ़िक में फँस गया था। Try saying it once!"
        : "Nice! That sounded super natural. अच्छा, तो आज का दिन कैसा रहा? — meaning, how was your day?";

      this.emit({ type: "user_transcript", turnId: `u-${Date.now()}`, text });
      this.emit({ type: "state", state: "thinking" });

      const turnId = `a-${Date.now()}`;
      const pcm = makeSamplePcmBase64(0.55, 440);

      this.timers.push(
        window.setTimeout(() => {
          this.emit({
            type: "assistant_text_delta",
            turnId,
            delta: reply,
            fullText: reply,
          });
          this.emit({ type: "state", state: "speaking" });
          this.emit({
            type: "audio_chunk",
            turnId,
            chunkIndex: 0,
            audioBase64: pcm,
            mimeType: "audio/pcm;rate=24000",
            firstAudioLatencyMs: 380,
          });
        }, 140)
      );

      const targetPhrases = text.toLowerCase().includes("traffic")
        ? [
            {
              devanagari: "मैं ट्रैफ़िक में फँस गया था।",
              hinglish: "main traifik mein phans gaya tha.",
            },
          ]
        : [
            {
              devanagari: "अच्छा, तो आज का दिन कैसा रहा?",
              hinglish: "achha, to aaj ka din kaisa raha?",
            },
          ];

      this.timers.push(
        window.setTimeout(() => {
          this.emit({
            type: "turn_complete",
            turnId,
            fullText: reply,
            firstAudioLatencyMs: 380,
            targetPhrases,
          });
          this.emit({ type: "state", state: "listening" });
        }, 280)
      );
    }
  }

  close(): void {
    this.clearPending();
    this.readyState = 3; // CLOSED
    this.onclose?.(new CloseEvent("close"));
  }

  private clearPending(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
  }
}
