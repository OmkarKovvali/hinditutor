import { useCallback, useEffect, useRef, useState } from "react";
import {
  CallBrief,
  ClientToRelayEvent,
  RelayToClientEventSchema,
  TargetHindiPhrase,
} from "@hinditutor/contracts";
import {
  Captions,
  Keyboard,
  Mic,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Send,
  Volume2,
} from "lucide-react";
import { StreamingAudioQueue } from "./audio-queue";
import { PlaybackGate } from "./playback-gate";
import { SandOrb } from "./SandOrb";
import { useTimeOfDay } from "./time-of-day";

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

function makeSilentWavBlobUrl(durationSec = 0.6): string {
  const sampleRate = 24000;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const v = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  v.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, "data");
  v.setUint32(40, dataSize, true);
  for (let i = 0; i < numSamples; i++) {
    const env = Math.min(1, i / 400, (numSamples - i) / 400);
    const val = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.16 * env;
    v.setInt16(44 + i * 2, Math.round(val * 32767), true);
  }
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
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

type ReplayMode = "normal" | "slow" | null;

interface TargetPhraseCardProps {
  phrases: TargetHindiPhrase[];
  replayingMode: ReplayMode;
  onPlay: (text: string, rate: number) => void;
  onPause: () => void;
}

function Landscape() {
  return (
    <div className="landscape" aria-hidden="true">
      <div className="landscape__light" />
      <div className="landscape__stars" />

      <svg
        className="landscape__dunes"
        viewBox="0 0 1440 520"
        preserveAspectRatio="none"
        focusable="false"
      >
        <path
          className="dune-far"
          d="M 0 140 C 125 112 210 55 340 80 C 475 105 535 177 675 159 C 830 139 905 56 1030 76 C 1180 100 1280 155 1440 78 L 1440 520 L 0 520 Z"
        />
        <path
          className="dune-near"
          d="M 0 210 C 120 152 210 170 335 215 C 490 271 635 285 785 221 C 928 161 1070 127 1180 156 C 1310 188 1370 220 1440 204 L 1440 520 L 0 520 Z"
        />
        <path
          className="dune-ground"
          d="M 0 302 C 165 234 318 260 475 319 C 670 391 820 388 1002 306 C 1170 231 1294 226 1440 253 L 1440 520 L 0 520 Z"
        />
        <path
          d="M 0 302 C 165 234 318 260 475 319 C 670 391 820 388 1002 306 C 1170 231 1294 226 1440 253"
          fill="none"
          stroke="#FFF4D8"
          strokeOpacity="0.17"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

function TargetPhraseCard({
  phrases,
  replayingMode,
  onPlay,
  onPause,
}: TargetPhraseCardProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [showRomanized, setShowRomanized] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
    setShowRomanized(false);
  }, [phrases]);

  if (phrases.length === 0) return null;

  const safeIndex = Math.min(activeIndex, phrases.length - 1);
  const phrase = phrases[safeIndex];
  const isNormalPlaying = replayingMode === "normal";
  const isSlowPlaying = replayingMode === "slow";

  const selectPhrase = (index: number) => {
    if (index === safeIndex) return;
    if (replayingMode !== null) {
      onPause();
    }
    setActiveIndex(index);
    setShowRomanized(false);
  };

  return (
    <section className="phrase-card" aria-label="Target Hindi phrase">
      {(phrases.length > 1 || phrase.hinglish) && (
        <div className="phrase-card__topline">
          {phrases.length > 1 && (
            <div
              className="phrase-switcher"
              role="group"
              aria-label="Choose target phrase"
            >
              {phrases.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`Show phrase ${index + 1}`}
                  aria-pressed={safeIndex === index}
                  className="phrase-switcher__button"
                  onClick={() => selectPhrase(index)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
          )}

          {phrase.hinglish && (
            <button
              type="button"
              className="romanization-toggle"
              aria-pressed={showRomanized}
              aria-label="Toggle Romanized Hindi"
              onClick={() => setShowRomanized((visible) => !visible)}
            >
              Aa
            </button>
          )}
        </div>
      )}

      <p className="phrase-card__hindi" lang="hi" aria-live="polite">
        {phrase.devanagari}
      </p>

      {showRomanized && phrase.hinglish && (
        <p className="phrase-card__romanized" lang="hi-Latn">
          {phrase.hinglish}
        </p>
      )}

      <div className="phrase-card__actions">
        <button
          type="button"
          className="phrase-play phrase-play--primary"
          aria-pressed={isNormalPlaying}
          onClick={() =>
            isNormalPlaying ? onPause() : onPlay(phrase.devanagari, 1)
          }
          aria-label={
            isNormalPlaying ? "Pause target phrase" : "Play target phrase"
          }
        >
          {isNormalPlaying ? (
            <Pause aria-hidden="true" />
          ) : (
            <Play aria-hidden="true" />
          )}
          <span>{isNormalPlaying ? "Pause" : "Play"}</span>
        </button>

        <button
          type="button"
          className="phrase-play phrase-play--slow"
          aria-pressed={isSlowPlaying}
          onClick={() =>
            isSlowPlaying ? onPause() : onPlay(phrase.devanagari, 0.75)
          }
          aria-label={
            isSlowPlaying
              ? "Pause slow target phrase"
              : "Play target phrase slowly at 0.75 speed"
          }
        >
          {isSlowPlaying ? (
            <Pause aria-hidden="true" />
          ) : (
            <Volume2 aria-hidden="true" />
          )}
          <span>{isSlowPlaying ? "Pause" : "0.75×"}</span>
        </button>
      </div>
    </section>
  );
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
  const [targetPhrases, setTargetPhrases] = useState<TargetHindiPhrase[]>([]);
  const [replayingMode, setReplayingMode] = useState<ReplayMode>(null);
  const [showCaptions, setShowCaptions] = useState(false);
  const [showTextBox, setShowTextBox] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [volume, setVolume] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const skyStyle = useTimeOfDay();

  const wsRef = useRef<VoiceSocketLike | null>(null);
  const audioQueueRef = useRef<StreamingAudioQueue | null>(null);
  const playbackGateRef = useRef<PlaybackGate>(new PlaybackGate());
  const phraseAudioRef = useRef<HTMLAudioElement | null>(null);
  const phraseClipCacheRef = useRef<Map<string, string>>(new Map());
  const phraseInflightRef = useRef<Map<string, Promise<string>>>(new Map());
  const replayingModeRef = useRef<ReplayMode>(null);
  const briefRef = useRef<CallBrief | null>(null);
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

  const stopPhraseAudio = useCallback(() => {
    const el = phraseAudioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    replayingModeRef.current = null;
    setReplayingMode(null);
  }, []);

  const ensurePhraseClipUrl = useCallback(
    async (rawText: string): Promise<string> => {
      const text = rawText.trim();
      const cached = phraseClipCacheRef.current.get(text);
      if (cached) return cached;

      const pending = phraseInflightRef.current.get(text);
      if (pending) return pending;

      const task = (async () => {
        // Offline Testing Canvas uses a local synthesized WAV clip with zero network calls
        if (socketFactory) {
          const url = makeSilentWavBlobUrl(0.65);
          phraseClipCacheRef.current.set(text, url);
          return url;
        }
        const res = await fetch("/api/phrase-audio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            speaker: briefRef.current?.speaker,
          }),
        });
        if (!res.ok) {
          throw new Error(`Phrase audio unavailable (${res.status})`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        phraseClipCacheRef.current.set(text, url);
        return url;
      })().finally(() => {
        phraseInflightRef.current.delete(text);
      });

      phraseInflightRef.current.set(text, task);
      return task;
    },
    [socketFactory]
  );

  useEffect(() => {
    const audioEl = new Audio();
    audioEl.preload = "auto";
    audioEl.onended = () => {
      replayingModeRef.current = null;
      setReplayingMode(null);
    };
    audioEl.onerror = () => {
      replayingModeRef.current = null;
      setReplayingMode(null);
    };
    phraseAudioRef.current = audioEl;

    return () => {
      audioEl.pause();
      phraseAudioRef.current = null;
      for (const url of phraseClipCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      phraseClipCacheRef.current.clear();
    };
  }, []);

  useEffect(() => {
    audioQueueRef.current = new StreamingAudioQueue((playing) => {
      speakingRef.current = playing;
      setIsAudioPlaying(playing);
      if (!playing) {
        playbackGateRef.current.markPlaybackFinished();
      }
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

      // Pause mic VAD while Vaani or local phrase clip is playing so speaker audio never triggers VAD.
      if (speakingRef.current || replayingModeRef.current !== null) {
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
    stopPhraseAudio();
    playbackGateRef.current.reset();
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
    setTargetPhrases([]);
    stopPhraseAudio();
    setLatencyMs(null);
    playbackGateRef.current.reset();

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
            briefRef.current = evt.brief;
            setBrief(evt.brief);
          } else if (evt.type === "state") {
            if (playbackGateRef.current.shouldAcceptState(evt.state)) {
              setCallState(evt.state);
            }
          } else if (evt.type === "user_transcript") {
            setUserLine(evt.text);
            setCaption("");
          } else if (evt.type === "assistant_text_delta") {
            setCaption(evt.fullText);
          } else if (evt.type === "audio_chunk") {
            if (!playbackGateRef.current.shouldAcceptAudio(evt.turnId)) {
              return;
            }
            if (evt.firstAudioLatencyMs !== undefined) {
              setLatencyMs(evt.firstAudioLatencyMs);
            }
            audioQueueRef.current?.enqueue(evt.audioBase64, evt.mimeType);
          } else if (evt.type === "turn_complete") {
            setCaption(evt.fullText);
            if (evt.targetPhrases && evt.targetPhrases.length > 0) {
              setTargetPhrases(evt.targetPhrases);
              // Pre-fetch each target phrase WAV silently in the background for 0ms Play/Pause!
              for (const p of evt.targetPhrases) {
                void ensurePhraseClipUrl(p.devanagari).catch(() => {});
              }
            }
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
      stopPhraseAudio();
      playbackGateRef.current.interruptActiveTurn();
      audioQueueRef.current?.stopAndClear();
      sendRelay({ type: "user_text", text });
    };
    return () => {
      externalInjectRef.current = null;
    };
  }, [externalInjectRef, sendRelay, stopPhraseAudio]);

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned || !inCall) return;
    setTextInput("");
    stopPhraseAudio();
    playbackGateRef.current.interruptActiveTurn();
    audioQueueRef.current?.stopAndClear();
    sendRelay({ type: "user_text", text: cleaned });
  };

  const effectiveState: CallState =
    isAudioPlaying || replayingMode !== null ? "speaking" : callState;

  const visualState: CallState =
    replayingMode !== null
      ? "speaking"
      : inCall
        ? effectiveState
        : "idle";

  const statusLabel =
    replayingMode === "slow"
      ? "Playing slowly"
      : replayingMode === "normal"
        ? "Playing your phrase"
        : !inCall
          ? "Tap to speak Hindi"
          : effectiveState === "transcribing"
            ? "Hearing you…"
            : effectiveState === "thinking"
              ? "Thinking…"
              : isAudioPlaying
                ? "Speaking · Tap to interrupt"
                : effectiveState === "speaking"
                  ? "Preparing to speak…"
                  : "Listening";

  const orbActionLabel = !inCall
    ? "Start Hindi voice call"
    : replayingMode !== null || isAudioPlaying
      ? "Interrupt Vaani"
      : "End Hindi voice call";

  const pauseTargetPhrase = useCallback(() => {
    stopPhraseAudio();
  }, [stopPhraseAudio]);

  const playTargetPhrase = useCallback(
    async (text: string, rate: number) => {
      const mode: ReplayMode = rate < 1 ? "slow" : "normal";

      // If Vaani is mid-sentence, cleanly silence her once via barge_in without touching the phrase player
      if (speakingRef.current || callState === "speaking") {
        playbackGateRef.current.interruptActiveTurn();
        audioQueueRef.current?.stopAndClear();
        if (inCallRef.current) {
          sendRelay({ type: "barge_in" });
        }
      }

      // Immediately flip Play -> Pause (0ms tactile feedback) and pause mic VAD
      replayingModeRef.current = mode;
      setReplayingMode(mode);

      try {
        const clipUrl = await ensurePhraseClipUrl(text);
        // Guard in case user already hit Pause while clip was still fetching
        if (replayingModeRef.current !== mode) return;
        const el = phraseAudioRef.current;
        if (!el) return;
        el.pause();
        if (el.src !== clipUrl) {
          el.src = clipUrl;
        }
        el.currentTime = 0;
        el.playbackRate = rate;
        (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch =
          true;
        await el.play();
      } catch (err) {
        if (replayingModeRef.current === mode) {
          replayingModeRef.current = null;
          setReplayingMode(null);
        }
        setError(
          err instanceof Error ? err.message : "Could not play phrase audio"
        );
      }
    },
    [callState, ensurePhraseClipUrl, sendRelay]
  );

  const handleOrbClick = () => {
    if (!inCall) {
      void startCall();
      return;
    }
    if (replayingModeRef.current !== null) {
      stopPhraseAudio();
      return;
    }
    if (isAudioPlaying) {
      playbackGateRef.current.interruptActiveTurn();
      audioQueueRef.current?.stopAndClear();
      sendRelay({ type: "barge_in" });
      setCallState("listening");
      return;
    }
    endCall();
  };

  return (
    <div
      className={`vaani-shell ${embedded ? "vaani-shell--embedded" : ""}`}
      style={skyStyle}
    >
      <Landscape />

      <header className="topbar">
        <div
          className="brand"
          title={
            brief
              ? `${brief.title} · ${brief.speaker}`
              : "Your Hindi voice tutor"
          }
        >
          <span className="brand__hindi" lang="hi">
            वाणी
          </span>

          <span className="brand__name">Vaani</span>

          <span className="sr-only">
            {brief
              ? `${brief.title} · ${brief.speaker}`
              : "Your Hindi voice tutor"}
          </span>
        </div>

        <div className="topbar__actions">
          {latencyMs !== null && (
            <span className="latency">{latencyMs} ms</span>
          )}

          <button
            type="button"
            className="utility-button"
            onClick={() => void audioQueueRef.current?.playTestChime()}
            title="Play a short chime to verify speakers are unlocked"
          >
            <Volume2 aria-hidden="true" />
            <span>Test</span>
          </button>

          <button
            type="button"
            className="utility-button"
            aria-pressed={showCaptions}
            onClick={() => setShowCaptions((visible) => !visible)}
            title="Toggle coaching transcript"
          >
            <Captions aria-hidden="true" />
            <span>CC</span>
          </button>
        </div>
      </header>

      <main className="voice-stage">
        <section className="orb-section" aria-label="Voice conversation">
          <div className="orb-system" data-state={visualState}>
            <button
              type="button"
              className="voice-orb"
              onClick={handleOrbClick}
              aria-label={orbActionLabel}
              aria-describedby="vaani-voice-status"
            >
              <SandOrb
                state={visualState}
                volume={volume}
                slow={replayingMode === "slow"}
              />
            </button>
          </div>

          <div
            className="voice-status"
            id="vaani-voice-status"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {visualState === "speaking" ? (
              <Volume2 aria-hidden="true" />
            ) : !inCall ? (
              <Phone aria-hidden="true" />
            ) : (
              <Mic aria-hidden="true" />
            )}

            <p className="voice-status__label">{statusLabel}</p>

            {!inCall && (
              <span className="sr-only">
                Press Space to start a call. Speak Hindi or ask in English.
              </span>
            )}
          </div>
        </section>

        <TargetPhraseCard
          phrases={targetPhrases}
          replayingMode={replayingMode}
          onPlay={playTargetPhrase}
          onPause={pauseTargetPhrase}
        />

        {showCaptions && (userLine || caption) && (
          <section className="transcript" aria-label="Coaching transcript">
            {userLine && (
              <div className="transcript__turn">
                <span>You</span>
                <p lang="hi">{userLine}</p>
              </div>
            )}

            {caption && (
              <div className="transcript__turn transcript__turn--vaani">
                <span>Vaani</span>
                <p lang="hi">{caption}</p>
              </div>
            )}
          </section>
        )}

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
      </main>

      <footer className="call-dock">
        {showTextBox && inCall && (
          <form className="text-drawer" onSubmit={handleSendText}>
            <label className="sr-only" htmlFor="vaani-text-input">
              Type a message to Vaani
            </label>

            <input
              id="vaani-text-input"
              type="text"
              value={textInput}
              onChange={(event) => setTextInput(event.target.value)}
              placeholder="Type Hindi or ask in English…"
            />

            <button
              type="submit"
              aria-label="Send typed message"
              disabled={!textInput.trim()}
            >
              <Send aria-hidden="true" />
            </button>
          </form>
        )}

        {inCall && (
          <div className="call-controls">
            {isUserSpeaking && (
              <button
                type="button"
                className="dock-button dock-button--send"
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
              >
                <Send aria-hidden="true" />
                <span>Send now</span>
              </button>
            )}

            <button
              type="button"
              className={`dock-button ${
                showTextBox ? "dock-button--selected" : ""
              }`}
              aria-pressed={showTextBox}
              onClick={() => setShowTextBox((visible) => !visible)}
            >
              <Keyboard aria-hidden="true" />
              <span>{showTextBox ? "Close" : "Type"}</span>
            </button>

            <button
              type="button"
              className="dock-button dock-button--end"
              onClick={endCall}
            >
              <PhoneOff aria-hidden="true" />
              <span>End Call</span>
            </button>
          </div>
        )}

        <p className="sr-only">
          {sessionId
            ? `Session ${sessionId} · Synced live to your agent via MCP`
            : "All memory, drills and reviews live in your agent via MCP"}
        </p>
      </footer>
    </div>
  );
}
