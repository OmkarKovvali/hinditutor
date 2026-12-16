import { useCallback, useEffect, useRef, useState } from "react";
import {
  CallBrief,
  ClientToRelayEvent,
  RelayToClientEventSchema,
} from "@hinditutor/contracts";
import {
  Captions,
  Keyboard,
  Mic,
  Phone,
  PhoneOff,
  Send,
  Volume2,
} from "lucide-react";
import { StreamingAudioQueue } from "./audio-queue";

type CallState = "idle" | "listening" | "transcribing" | "thinking" | "speaking";

function getRelayUrl(): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const params = new URLSearchParams(window.location.search);
  const guestQuery =
    params.get("guest") === "1" || params.get("guest") === "true"
      ? "?guest=1"
      : "";
  return `${proto}//${window.location.host}/ws${guestQuery}`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export interface VoiceSocketLike {
  readyState: number;
  onopen: ((ev: Event) => unknown) | null;
  onmessage: ((ev: MessageEvent) => unknown) | null;
  onerror: ((ev: Event) => unknown) | null;
  onclose: ((ev: CloseEvent) => unknown) | null;
  send: (data: string) => void;
  close: () => void;
}

export interface AppProps {
  socketFactory?: (url: string) => VoiceSocketLike;
  vadPauseMs?: number;
  embedded?: boolean;
  disableMic?: boolean;
  externalInjectRef?: React.MutableRefObject<((text: string) => void) | null>;
}

export function App({
  socketFactory,
  vadPauseMs = 2400,
  embedded = false,
  disableMic = false,
  externalInjectRef,
}: AppProps = {}) {
  const [inCall, setInCall] = useState(false);
  const [callState, setCallState] = useState<CallState>("idle");
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [brief, setBrief] = useState<CallBrief | null>(null);
  const [sessionId, setSessionId] = useState<string>("");
  const [caption, setCaption] = useState<string>("");
  const [userLine, setUserLine] = useState<string>("");
  const [showCaptions, setShowCaptions] = useState(true);
  const [showTextBox, setShowTextBox] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [volume, setVolume] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<VoiceSocketLike | null>(null);
  const audioQueueRef = useRef<StreamingAudioQueue | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const inCallRef = useRef(false);
  const speakingRef = useRef(false);
  const speechActiveRef = useRef(false);
  const speechStartedAtRef = useRef<number>(0);
  const silenceSinceRef = useRef<number | null>(null);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);

  useEffect(() => {
    audioQueueRef.current = new StreamingAudioQueue((playing) => {
      speakingRef.current = playing;
      setIsAudioPlaying(playing);
    });
    return () => {
      audioQueueRef.current?.stopAndClear();
    };
  }, []);

  const sendRelay = useCallback((evt: ClientToRelayEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(evt));
    }
  }, []);

  const stopMicPipeline = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setVolume(0);
    speechActiveRef.current = false;
    silenceSinceRef.current = null;
  }, []);

  const startUtteranceRecorder = useCallback(
    (stream: MediaStream) => {
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";

      const rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, {
          type: rec.mimeType || "audio/webm",
        });
        chunksRef.current = [];
        if (inCallRef.current && blob.size > 1400) {
          const audioBase64 = await blobToBase64(blob);
          sendRelay({
            type: "user_audio",
            audioBase64,
            mimeType: blob.type || "audio/webm",
          });
        }
      };

      recorderRef.current = rec;
      rec.start(120);
    },
    [sendRelay]
  );

  const startMicPipeline = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    streamRef.current = stream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!inCallRef.current) return;

      analyser.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i++) {
        const n = (data[i] - 128) / 128;
        sumSq += n * n;
      }
      const rms = Math.sqrt(sumSq / data.length);
      setVolume(Math.min(1, rms * 7));

      const now = Date.now();
      const isLoud = rms > 0.032;

      // Pause mic VAD while Vaani is actively playing so speaker echo never self-cancels audio.
      // User can tap the green orb anytime to interrupt immediately.
      if (speakingRef.current) {
        if (speechActiveRef.current) {
          speechActiveRef.current = false;
          setIsUserSpeaking(false);
          silenceSinceRef.current = null;
          if (recorderRef.current && recorderRef.current.state === "recording") {
            recorderRef.current.ondataavailable = null;
            recorderRef.current.onstop = null;
            recorderRef.current.stop();
          }
        }
      } else {
        if (isLoud) {
          silenceSinceRef.current = null;
          if (!speechActiveRef.current) {
            speechActiveRef.current = true;
            speechStartedAtRef.current = now;
            setIsUserSpeaking(true);
            startUtteranceRecorder(stream);
          }
        } else if (speechActiveRef.current) {
          if (silenceSinceRef.current === null) {
            silenceSinceRef.current = now;
          } else if (now - silenceSinceRef.current > vadPauseMs) {
            speechActiveRef.current = false;
            setIsUserSpeaking(false);
            silenceSinceRef.current = null;
            if (recorderRef.current && recorderRef.current.state === "recording") {
              recorderRef.current.stop();
            }
          }
        }

        // Safety cap at 26s per single unbroken utterance (Sarvam REST STT max is 30s)
        if (
          speechActiveRef.current &&
          now - speechStartedAtRef.current > 26000
        ) {
          speechActiveRef.current = false;
          setIsUserSpeaking(false);
          silenceSinceRef.current = null;
          if (recorderRef.current && recorderRef.current.state === "recording") {
            recorderRef.current.stop();
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [sendRelay, startUtteranceRecorder]);

  const endCall = useCallback(() => {
    inCallRef.current = false;
    setInCall(false);
    setCallState("idle");
    audioQueueRef.current?.stopAndClear();
    stopMicPipeline();
    sendRelay({ type: "end_call" });
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, [sendRelay, stopMicPipeline]);

  const startCall = useCallback(async () => {
    // Unlock Web Audio playback synchronously inside the user gesture
    audioQueueRef.current?.unlock();
    setError(null);
    setCaption("");
    setUserLine("");
    setLatencyMs(null);

    try {
      const relayUrl = getRelayUrl();
      const ws: VoiceSocketLike = socketFactory
        ? socketFactory(relayUrl)
        : new WebSocket(relayUrl);
      wsRef.current = ws;

      ws.onopen = async () => {
        inCallRef.current = true;
        setInCall(true);
        sendRelay({ type: "start_call" });
        if (!disableMic) {
          try {
            await startMicPipeline();
            // Re-verify AudioContext is running after macOS getUserMedia route switch
            await audioQueueRef.current?.unlock();
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : "Microphone permission denied. You can still type below."
            );
          }
        }
      };

      ws.onmessage = (e) => {
        try {
          const evt = RelayToClientEventSchema.parse(JSON.parse(e.data));
          if (evt.type === "call_ready") {
            setSessionId(evt.sessionId);
            setBrief(evt.brief);
          } else if (evt.type === "state") {
            setCallState(evt.state);
          } else if (evt.type === "user_transcript") {
            setUserLine(evt.text);
            setCaption("");
          } else if (evt.type === "assistant_text_delta") {
            setCaption(evt.fullText);
          } else if (evt.type === "audio_chunk") {
            if (evt.firstAudioLatencyMs !== undefined) {
              setLatencyMs(evt.firstAudioLatencyMs);
            }
            audioQueueRef.current?.enqueue(evt.audioBase64, evt.mimeType);
          } else if (evt.type === "turn_complete") {
            setCaption(evt.fullText);
            if (evt.firstAudioLatencyMs !== undefined) {
              setLatencyMs(evt.firstAudioLatencyMs);
            }
          } else if (evt.type === "barge_in_ack") {
            audioQueueRef.current?.stopAndClear();
          } else if (evt.type === "error") {
            setError(evt.message);
          }
        } catch {
          // ignore malformed event
        }
      };

      ws.onerror = () => {
        setError(
          `Cannot reach voice relay at ${getRelayUrl()}. Make sure the server is running.`
        );
      };

      ws.onclose = () => {
        if (inCallRef.current) {
          inCallRef.current = false;
          setInCall(false);
          setCallState("idle");
          stopMicPipeline();
        }
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start call.");
    }
  }, [sendRelay, startMicPipeline, stopMicPipeline]);

  // Spacebar toggles call when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      if (inCallRef.current) endCall();
      else void startCall();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [endCall, startCall]);

  useEffect(() => {
    return () => {
      inCallRef.current = false;
      stopMicPipeline();
      wsRef.current?.close();
    };
  }, [stopMicPipeline]);

  useEffect(() => {
    if (!externalInjectRef) return;
    externalInjectRef.current = (text: string) => {
      if (!inCallRef.current) return;
      audioQueueRef.current?.stopAndClear();
      sendRelay({ type: "user_text", text });
    };
    return () => {
      externalInjectRef.current = null;
    };
  }, [externalInjectRef, sendRelay]);

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned || !inCall) return;
    setTextInput("");
    audioQueueRef.current?.stopAndClear();
    sendRelay({ type: "user_text", text: cleaned });
  };

  const effectiveState: CallState = isAudioPlaying ? "speaking" : callState;

  const orbScale =
    effectiveState === "listening"
      ? 1 + volume * 0.24
      : effectiveState === "speaking"
      ? 1.06
      : 1;

  const statusLabel = !inCall
    ? "Tap the orb or press Space to talk"
    : effectiveState === "transcribing"
    ? "Hearing you…"
    : effectiveState === "thinking"
    ? "Thinking…"
    : effectiveState === "speaking"
    ? "Vaani is speaking — tap orb to interrupt"
    : "Listening — speak Hindi or ask in English";

  const handleOrbClick = () => {
    if (!inCall) {
      void startCall();
      return;
    }
    if (isAudioPlaying) {
      audioQueueRef.current?.stopAndClear();
      sendRelay({ type: "barge_in" });
      return;
    }
    endCall();
  };

  return (
    <div
      className={`flex flex-col items-center justify-between bg-[#FAF7F2] px-6 py-6 text-[#1C1917] ${
        embedded ? "h-full min-h-[560px] rounded-2xl border border-[#E7DFD3] shadow-sm" : "min-h-screen"
      }`}
    >
      {/* Top Minimal Status Strip */}
      <header className="flex w-full max-w-xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D95D39] font-hindi text-base font-bold text-white">
            वा
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">
              Vaani <span className="font-hindi font-semibold text-[#D95D39]">वाणी</span>
            </p>
            <p className="text-[11px] text-[#78716C]">
              {brief ? `${brief.title} · ${brief.speaker}` : "Agent-driven Hindi voice"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {latencyMs !== null && (
            <span className="rounded-full bg-[#EDF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#2D6A4F]">
              {latencyMs} ms
            </span>
          )}
          <button
            type="button"
            onClick={() => void audioQueueRef.current?.playTestChime()}
            className="inline-flex items-center gap-1 rounded-full border border-[#E7DFD3] bg-white px-2.5 py-1 text-xs font-medium text-[#57534E] hover:bg-[#F5EFE6]"
            title="Play a short chime to verify speakers are unlocked"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Test</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCaptions((c) => !c)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              showCaptions
                ? "border-[#1C1917] bg-[#1C1917] text-white"
                : "border-[#E7DFD3] bg-white text-[#57534E]"
            }`}
            title="Toggle live captions"
          >
            <Captions className="h-3.5 w-3.5" />
            <span>CC</span>
          </button>
        </div>
      </header>

      {/* Center Voice Orb */}
      <main className="flex w-full max-w-lg flex-col items-center justify-center gap-8 py-8">
        <div className="relative flex items-center justify-center">
          {inCall && (
            <div
              className="pointer-events-none absolute h-52 w-52 rounded-full bg-[#D95D39]/15 blur-xl transition-transform duration-100"
              style={{ transform: `scale(${orbScale + 0.15})` }}
            />
          )}

          <button
            type="button"
            onClick={handleOrbClick}
            aria-label={
              !inCall
                ? "Start Hindi voice call"
                : effectiveState === "speaking"
                ? "Interrupt Vaani"
                : "End Hindi voice call"
            }
            className={`relative flex h-44 w-44 items-center justify-center rounded-full shadow-xl transition-all duration-200 active:scale-95 ${
              !inCall
                ? "animate-orb-breathe bg-gradient-to-br from-[#E26D47] to-[#C24523] text-white hover:shadow-2xl"
                : effectiveState === "speaking"
                ? "bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] text-white"
                : "bg-gradient-to-br from-[#D95D39] to-[#B43E1D] text-white"
            }`}
            style={{ transform: `scale(${orbScale})` }}
          >
            {!inCall ? (
              <Phone className="h-12 w-12" />
            ) : effectiveState === "speaking" ? (
              <Volume2 className="h-12 w-12 animate-pulse" />
            ) : (
              <Mic className="h-12 w-12" />
            )}
          </button>
        </div>

        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold text-[#44403C]">{statusLabel}</p>

          {showCaptions && (userLine || caption) && (
            <div className="mx-auto max-w-md space-y-1.5 rounded-2xl border border-[#E7DFD3] bg-white/90 px-5 py-3.5 shadow-xs">
              {userLine && (
                <p className="font-hindi text-xs text-[#78716C]">
                  You: {userLine}
                </p>
              )}
              {caption && (
                <p className="font-hindi text-base font-medium leading-relaxed text-[#1C1917]">
                  {caption}
                </p>
              )}
            </div>
          )}

          {error && (
            <p className="mx-auto max-w-md rounded-xl border border-[#F2C6B6] bg-[#FFF3EE] px-3.5 py-2 text-xs text-[#9A3412]">
              {error}
            </p>
          )}
        </div>
      </main>

      {/* Bottom Minimal Controls */}
      <footer className="flex w-full max-w-xl flex-col items-center gap-3">
        {showTextBox && inCall && (
          <form
            onSubmit={handleSendText}
            className="flex w-full max-w-md items-center gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Type Hindi or ask in English (e.g. 'how do I say...')"
              className="flex-1 rounded-xl border border-[#E7DFD3] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#D95D39]"
            />
            <button
              type="submit"
              disabled={!textInput.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1C1917] text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}

        <div className="flex items-center gap-3">
          {inCall && (
            <>
              {isUserSpeaking && (
                <button
                  type="button"
                  onClick={() => {
                    speechActiveRef.current = false;
                    setIsUserSpeaking(false);
                    silenceSinceRef.current = null;
                    if (
                      recorderRef.current &&
                      recorderRef.current.state === "recording"
                    ) {
                      recorderRef.current.stop();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#D95D39] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C34E2C]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send now</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowTextBox((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E7DFD3] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] hover:bg-[#F5EFE6]"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>{showTextBox ? "Hide text" : "Type"}</span>
              </button>
              <button
                type="button"
                onClick={endCall}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E2B]"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                <span>End Call</span>
              </button>
            </>
          )}
        </div>

        <p className="text-[11px] text-[#A8A29E]">
          {sessionId
            ? `Session ${sessionId} · Synced live to your agent via MCP`
            : "All memory, drills & reviews live in your agent via MCP"}
        </p>
      </footer>
    </div>
  );
}
