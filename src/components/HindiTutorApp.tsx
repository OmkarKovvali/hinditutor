"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Flame,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Settings,
  Square,
  Volume2,
} from "lucide-react";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { BULBUL_V3_VOICES, LEVELS, SCENARIOS } from "@/lib/scenarios";
import {
  DEFAULT_SETTINGS,
  PracticeStats,
  loadMistakes,
  loadPhrases,
  loadSettings,
  loadStats,
  recordTurnStat,
  saveMistakes,
  savePhrases,
  saveSettings,
} from "@/lib/storage";
import {
  ChatMessage,
  MistakeRecord,
  SavedPhrase,
  Scenario,
  ServerKeyStatus,
  SuggestedReply,
  TutorSettings,
  TutorTurnResponse,
  VocabHighlight,
} from "@/lib/types";
import { MessageBubble } from "./MessageBubble";
import { SettingsModal } from "./SettingsModal";
import { SidePanel } from "./SidePanel";

function createOpeningMessage(scenario: Scenario): ChatMessage {
  return {
    id: `open-${scenario.id}-${Date.now()}`,
    role: "assistant",
    createdAt: Date.now(),
    replyDevanagari: scenario.opening.devanagari,
    replyHinglish: scenario.opening.hinglish,
    replyEnglish: scenario.opening.english,
    correction: null,
    suggestedReplies: scenario.starterHints,
    vocabHighlights: [],
  };
}

export function HindiTutorApp() {
  const [settings, setSettings] = useState<TutorSettings>(DEFAULT_SETTINGS);
  const [serverKeys, setServerKeys] = useState<ServerKeyStatus>({
    sarvam: false,
    gemini: false,
    openai: false,
    anthropic: false,
  });
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createOpeningMessage(SCENARIOS[0]),
  ]);
  const [textInput, setTextInput] = useState("");
  const [status, setStatus] = useState<
    "idle" | "transcribing" | "thinking" | "speaking"
  >("idle");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [isPlayingKey, setIsPlayingKey] = useState<string | null>(null);

  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [phrases, setPhrases] = useState<SavedPhrase[]>([]);
  const [stats, setStats] = useState<PracticeStats>({
    totalTurns: 0,
    todayTurns: 0,
    lastActiveDate: "",
    streakDays: 0,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const currentScenario = useMemo(
    () => SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0],
    [scenarioId]
  );

  const savedDevanagariSet = useMemo(
    () => new Set(phrases.map((p) => p.devanagari)),
    [phrases]
  );

  // Hydrate persisted state & check server env keys
  useEffect(() => {
    setSettings(loadSettings());
    setMistakes(loadMistakes());
    setPhrases(loadPhrases());
    setStats(loadStats());

    fetch("/api/config")
      .then((r) => r.json())
      .then((data: ServerKeyStatus) => setServerKeys(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const updateSettings = useCallback((patch: Partial<TutorSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsPlayingKey(null);
    setStatus((s) => (s === "speaking" ? "idle" : s));
  }, []);

  const playText = useCallback(
    async (
      text: string,
      playKey: string,
      paceOverride?: number,
      speakerOverride?: string
    ) => {
      if (!text.trim()) return;
      stopAudio();
      setErrorBanner(null);

      const speaker =
        speakerOverride ||
        (settings.ttsModel === "bulbul:v4-flash"
          ? settings.v4Speaker
          : settings.speaker);
      const pace = paceOverride ?? settings.pace;
      const cacheKey = `${settings.ttsModel}|${speaker}|${pace.toFixed(2)}|${text}`;

      setIsPlayingKey(playKey);
      setStatus("speaking");

      try {
        let dataUrl = audioCacheRef.current.get(cacheKey);
        if (!dataUrl) {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
          };
          if (settings.sarvamApiKey.trim()) {
            headers["x-sarvam-key"] = settings.sarvamApiKey.trim();
          }

          const res = await fetch("/api/tts", {
            method: "POST",
            headers,
            body: JSON.stringify({
              text,
              speaker,
              model: settings.ttsModel,
              pace,
              target_language_code: "hi-IN",
            }),
          });

          const data = (await res.json()) as {
            audioBase64?: string;
            mimeType?: string;
            error?: string;
          };

          if (!res.ok || !data.audioBase64) {
            throw new Error(data.error || "Could not synthesize Hindi speech.");
          }

          dataUrl = `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`;
          audioCacheRef.current.set(cacheKey, dataUrl);
        }

        const audio = new Audio(dataUrl);
        audioRef.current = audio;

        audio.onended = () => {
          setIsPlayingKey(null);
          setStatus((s) => (s === "speaking" ? "idle" : s));
        };
        audio.onerror = () => {
          setIsPlayingKey(null);
          setStatus((s) => (s === "speaking" ? "idle" : s));
        };

        await audio.play();
      } catch (err) {
        setIsPlayingKey(null);
        setStatus("idle");
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to play audio."
        );
      }
    },
    [
      settings.pace,
      settings.sarvamApiKey,
      settings.speaker,
      settings.ttsModel,
      settings.v4Speaker,
      stopAudio,
    ]
  );

  const sendUserMessage = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || status === "thinking" || status === "transcribing") return;

      stopAudio();
      setErrorBanner(null);
      setTextInput("");

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        createdAt: Date.now(),
        text: cleaned,
      };

      const updatedMessages = [...messages, userMsg];
      setMessages(updatedMessages);
      setStatus("thinking");

      // Update practice streak stats
      setStats((prev) => recordTurnStat(prev));

      try {
        const history = updatedMessages.map((m) => ({
          role: m.role,
          content:
            m.role === "user"
              ? m.text || ""
              : m.replyDevanagari || m.replyHinglish || "",
        }));

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (settings.sarvamApiKey.trim()) {
          headers["x-sarvam-key"] = settings.sarvamApiKey.trim();
        }
        const llmKey =
          settings.llmProvider === "gemini"
            ? settings.geminiApiKey
            : settings.llmProvider === "openai"
            ? settings.openaiApiKey
            : settings.llmProvider === "anthropic"
            ? settings.anthropicApiKey
            : "";
        if (llmKey.trim()) {
          headers["x-llm-key"] = llmKey.trim();
        }

        const res = await fetch("/api/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            provider: settings.llmProvider,
            level: settings.level,
            scenarioId: currentScenario.id,
            history,
            pastMistakes: mistakes.slice(0, 8),
          }),
        });

        const data = (await res.json()) as TutorTurnResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Tutor reply failed.");
        }

        const assistantId = `a-${Date.now()}`;
        const assistantMsg: ChatMessage = {
          id: assistantId,
          role: "assistant",
          createdAt: Date.now(),
          replyDevanagari: data.replyDevanagari,
          replyHinglish: data.replyHinglish,
          replyEnglish: data.replyEnglish,
          correction: data.correction,
          suggestedReplies: data.suggestedReplies,
          vocabHighlights: data.vocabHighlights,
        };

        setMessages((prev) => [...prev, assistantMsg]);

        // Save new correction into Mistakes Log automatically
        if (data.correction && data.correction.nativeWayDevanagari) {
          setMistakes((prev) => {
            const exists = prev.some(
              (m) =>
                m.nativeWayDevanagari === data.correction!.nativeWayDevanagari
            );
            if (exists) return prev;
            const record: MistakeRecord = {
              id: `mistake-${Date.now()}`,
              whatYouSaid: data.correction!.whatYouSaid || cleaned,
              nativeWayDevanagari: data.correction!.nativeWayDevanagari,
              nativeWayHinglish: data.correction!.nativeWayHinglish,
              why: data.correction!.why,
              createdAt: Date.now(),
              practicedCount: 0,
            };
            const next = [record, ...prev].slice(0, 40);
            saveMistakes(next);
            return next;
          });
        }

        setStatus("idle");

        if (settings.autoPlayAudio && data.replyDevanagari) {
          await playText(data.replyDevanagari, `${assistantId}-normal`);
        }
      } catch (err) {
        setStatus("idle");
        setErrorBanner(
          err instanceof Error ? err.message : "Something went wrong."
        );
      }
    },
    [
      currentScenario.id,
      messages,
      mistakes,
      playText,
      settings.anthropicApiKey,
      settings.autoPlayAudio,
      settings.geminiApiKey,
      settings.level,
      settings.llmProvider,
      settings.openaiApiKey,
      settings.sarvamApiKey,
      status,
      stopAudio,
    ]
  );

  const handleAudioReady = useCallback(
    async (blob: Blob) => {
      setStatus("transcribing");
      setErrorBanner(null);

      try {
        const fd = new FormData();
        fd.append("file", blob, "speech.webm");
        fd.append("language_code", "hi-IN");
        fd.append("mode", "codemix");

        const headers: Record<string, string> = {};
        if (settings.sarvamApiKey.trim()) {
          headers["x-sarvam-key"] = settings.sarvamApiKey.trim();
        }

        const res = await fetch("/api/stt", {
          method: "POST",
          headers,
          body: fd,
        });

        const data = (await res.json()) as {
          transcript?: string;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Could not transcribe audio.");
        }

        const transcript = data.transcript?.trim();
        if (!transcript) {
          setStatus("idle");
          setErrorBanner("Didn't catch any speech—try speaking a bit closer to the mic.");
          return;
        }

        setStatus("idle");
        await sendUserMessage(transcript);
      } catch (err) {
        setStatus("idle");
        setErrorBanner(
          err instanceof Error ? err.message : "Speech recognition failed."
        );
      }
    },
    [sendUserMessage, settings.sarvamApiKey]
  );

  const { isRecording, volumeLevel, startRecording, stopRecording } =
    useVoiceRecorder({
      handsFreeAutoStop: settings.handsFreeVad,
      onAudioReady: handleAudioReady,
      onError: (msg) => setErrorBanner(msg),
    });

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      stopAudio();
      startRecording();
    }
  }, [isRecording, startRecording, stopAudio, stopRecording]);

  // Spacebar shortcut to talk when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || settingsOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      toggleRecording();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen, toggleRecording]);

  const handleSelectScenario = (id: string) => {
    stopAudio();
    setScenarioId(id);
    const sc = SCENARIOS.find((s) => s.id === id) || SCENARIOS[0];
    const openMsg = createOpeningMessage(sc);
    setMessages([openMsg]);
    setErrorBanner(null);
  };

  const handleSavePhrase = (item: VocabHighlight) => {
    setPhrases((prev) => {
      if (prev.some((p) => p.devanagari === item.wordDevanagari)) return prev;
      const next: SavedPhrase[] = [
        {
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          devanagari: item.wordDevanagari,
          hinglish: item.wordHinglish,
          meaning: item.meaning,
          savedAt: Date.now(),
        },
        ...prev,
      ];
      savePhrases(next);
      return next;
    });
  };

  const handleDeleteMistake = (id: string) => {
    setMistakes((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveMistakes(next);
      return next;
    });
  };

  const handleDeletePhrase = (id: string) => {
    setPhrases((prev) => {
      const next = prev.filter((p) => p.id !== id);
      savePhrases(next);
      return next;
    });
  };

  const latestAssistant = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");
  const activeSuggestions: SuggestedReply[] =
    latestAssistant?.suggestedReplies || [];

  const activeVoiceName =
    settings.ttsModel === "bulbul:v4-flash"
      ? settings.v4Speaker
      : BULBUL_V3_VOICES.find((v) => v.id === settings.speaker)?.name ||
        settings.speaker;

  const isBusy = status === "transcribing" || status === "thinking";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#FAF7F2]">
      {/* Top Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E7DFD3] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D95D39] font-hindi text-lg font-bold text-white shadow-sm">
            वा
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-[#1C1917]">
                Vaani <span className="font-hindi font-semibold text-[#D95D39]">वाणी</span>
              </h1>
              <span className="hidden rounded-full bg-[#F5EFE6] px-2 py-0.5 text-[10px] font-semibold text-[#57534E] sm:inline-block">
                Sarvam {activeVoiceName} · {settings.pace.toFixed(2)}×
              </span>
            </div>
            <p className="text-[11px] text-[#78716C]">
              Native Indian Hindi Speaking Tutor
            </p>
          </div>
        </div>

        {/* Center Level Switcher */}
        <div className="hidden items-center gap-1 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-1 md:flex">
          {LEVELS.map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => updateSettings({ level: lvl.id })}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                settings.level === lvl.id
                  ? "bg-white text-[#1C1917] shadow-xs ring-1 ring-[#E7DFD3]"
                  : "text-[#78716C] hover:text-[#1C1917]"
              }`}
              title={lvl.description}
            >
              {lvl.label}
            </button>
          ))}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <div
            className="hidden items-center gap-1.5 rounded-full bg-[#FFF5EE] px-2.5 py-1 text-xs font-semibold text-[#C34E2C] sm:flex"
            title={`${stats.totalTurns} total turns spoken`}
          >
            <Flame className="h-3.5 w-3.5 fill-current" />
            <span>{stats.todayTurns} today</span>
          </div>

          <button
            type="button"
            onClick={() =>
              updateSettings({ earFirstMode: !settings.earFirstMode })
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              settings.earFirstMode
                ? "border-[#D95D39] bg-[#FFF5F1] text-[#C34E2C]"
                : "border-[#E7DFD3] bg-white text-[#57534E] hover:bg-[#F5EFE6]"
            }`}
            title="Ear-First mode blurs text until you tap so you train your listening"
          >
            <Headphones className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ear-First</span>
          </button>

          <button
            type="button"
            onClick={() => setMobilePanelOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E7DFD3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57534E] lg:hidden"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{mistakes.length + phrases.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7DFD3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition hover:bg-[#F5EFE6]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Voice &amp; Setup</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Scenario Rail */}
        <aside className="hidden w-60 shrink-0 flex-col border-r border-[#E7DFD3] bg-[#FBF9F5] p-3 md:flex">
          <p className="mb-2 px-2 text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
            Practice Scenarios
          </p>
          <div className="flex-1 space-y-1.5 overflow-y-auto">
            {SCENARIOS.map((sc) => {
              const active = sc.id === currentScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleSelectScenario(sc.id)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                    active
                      ? "border-[#D95D39]/50 bg-white shadow-xs"
                      : "border-transparent bg-transparent hover:bg-[#F3ECE1]/70"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">{sc.emoji}</span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#1C1917]">
                        {sc.title}
                      </p>
                      <p className="font-hindi truncate text-[11px] text-[#D95D39]">
                        {sc.hindiTitle}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => handleSelectScenario(currentScenario.id)}
            className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-[#E7DFD3] bg-white px-3 py-2 text-xs font-semibold text-[#44403C] hover:bg-[#F5EFE6]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restart Conversation
          </button>
        </aside>

        {/* Center Conversation Stage */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Mobile Scenario Strip */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-[#E7DFD3] bg-[#FBF9F5] px-3 py-2 md:hidden">
            {SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleSelectScenario(sc.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  sc.id === currentScenario.id
                    ? "bg-[#D95D39] text-white"
                    : "bg-white text-[#57534E] ring-1 ring-[#E7DFD3]"
                }`}
              >
                {sc.emoji} {sc.title}
              </button>
            ))}
          </div>

          {/* Scenario Banner */}
          <div className="flex items-center justify-between border-b border-[#EFE8DC] bg-[#FAF7F2]/90 px-4 py-2">
            <div className="flex items-center gap-2">
              <span>{currentScenario.emoji}</span>
              <div>
                <span className="text-xs font-semibold text-[#1C1917]">
                  {currentScenario.title}
                </span>
                <span className="mx-1.5 text-[#C7BEB2]">·</span>
                <span className="text-xs text-[#78716C]">
                  {currentScenario.tagline}
                </span>
              </div>
            </div>
            {isPlayingKey && (
              <button
                type="button"
                onClick={stopAudio}
                className="inline-flex items-center gap-1 rounded-full bg-[#1C1917] px-2.5 py-1 text-[11px] font-medium text-white"
              >
                <Square className="h-2.5 w-2.5 fill-current" /> Stop Audio
              </button>
            )}
          </div>

          {/* Error Banner */}
          {errorBanner && (
            <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#F2C6B6] bg-[#FFF3EE] px-3.5 py-2.5 text-xs text-[#9A3412]">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Message Feed */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
            {messages.map((m) => (
              <MessageBubble
                key={m.id}
                message={m}
                settings={settings}
                isPlayingKey={isPlayingKey}
                onPlayText={(text, key, pace) => playText(text, key, pace)}
                onSavePhrase={handleSavePhrase}
                savedDevanagariSet={savedDevanagariSet}
              />
            ))}

            {isBusy && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#78716C]">
                <Loader2 className="h-4 w-4 animate-spin text-[#D95D39]" />
                <span>
                  {status === "transcribing"
                    ? "Listening to your Hindi (Sarvam Saaras)…"
                    : "Vaani is thinking of a natural reply…"}
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick-Hint Suggested Replies (if you freeze) */}
          {activeSuggestions.length > 0 && !isBusy && (
            <div className="border-t border-[#EFE8DC] bg-[#FBF9F5] px-4 py-2">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#A8A29E]">
                Stuck? Tap to hear or try saying:
              </p>
              <div className="flex flex-wrap gap-2">
                {activeSuggestions.map((s, idx) => {
                  const hintKey = `hint-${idx}-${s.devanagari.slice(0, 8)}`;
                  return (
                    <div
                      key={hintKey}
                      className="inline-flex items-center overflow-hidden rounded-xl border border-[#E7DFD3] bg-white text-xs shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                    >
                      <button
                        type="button"
                        onClick={() => playText(s.devanagari, hintKey, 0.88)}
                        className="border-r border-[#F0E9DE] px-2 py-1.5 text-[#D95D39] hover:bg-[#FFF5F1]"
                        title="Hear pronunciation first"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => sendUserMessage(s.devanagari)}
                        className="px-2.5 py-1.5 text-left hover:bg-[#FAF7F2]"
                        title={`Meaning: ${s.english}`}
                      >
                        <span className="font-medium text-[#1C1917]">
                          {s.hinglish}
                        </span>
                        <span className="ml-1.5 text-[11px] text-[#78716C]">
                          ({s.english})
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Voice + Text Control Dock */}
          <div className="shrink-0 border-t border-[#E7DFD3] bg-white px-4 py-3.5 sm:px-6">
            <div className="mx-auto flex max-w-2xl flex-col gap-3">
              {/* Primary Voice Bar */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    {isRecording && (
                      <span
                        className="animate-pulse-ring absolute inset-0 rounded-full bg-[#D95D39]/35"
                        style={{
                          transform: `scale(${1 + volumeLevel * 0.45})`,
                        }}
                      />
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={toggleRecording}
                      className={`relative flex h-14 w-14 items-center justify-center rounded-full shadow-md transition active:scale-95 disabled:opacity-50 ${
                        isRecording
                          ? "bg-[#B91C1C] text-white"
                          : "bg-[#D95D39] text-white hover:bg-[#C34E2C]"
                      }`}
                      title="Click or press Spacebar to speak Hindi"
                    >
                      {isRecording ? (
                        <MicOff className="h-6 w-6" />
                      ) : (
                        <Mic className="h-6 w-6" />
                      )}
                    </button>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-[#1C1917]">
                      {isRecording
                        ? "Listening… speak in Hindi or Hinglish"
                        : isBusy
                        ? "Processing…"
                        : "Tap mic or press Space to speak"}
                    </p>
                    <p className="text-xs text-[#78716C]">
                      {isRecording
                        ? settings.handsFreeVad
                          ? "Auto-sends when you pause, or tap to send now"
                          : "Tap again (or Space) when you finish your sentence"
                        : "Sarvam Saaras hears natural Hindi + mixed English words"}
                    </p>
                  </div>
                </div>

                <label className="hidden cursor-pointer items-center gap-1.5 rounded-full border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#57534E] sm:inline-flex">
                  <input
                    type="checkbox"
                    checked={settings.handsFreeVad}
                    onChange={(e) =>
                      updateSettings({ handsFreeVad: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-[#D95D39]"
                  />
                  <span>Auto-stop</span>
                </label>
              </div>

              {/* Text Input Fallback */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendUserMessage(textInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  disabled={isBusy}
                  placeholder="Or type in Hindi / Hinglish (e.g. 'Main aaj office se late aaya')…"
                  className="flex-1 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] outline-none focus:border-[#D95D39] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={!textInput.trim() || isBusy}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#1C1917] text-white transition hover:bg-[#332E2B] disabled:opacity-40"
                  title="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </main>

        {/* Right Corrections & Phrasebook Panel (Desktop) */}
        <div className="hidden w-80 shrink-0 lg:block">
          <SidePanel
            mistakes={mistakes}
            phrases={phrases}
            isPlayingKey={isPlayingKey}
            onPlayText={(text, key, pace) => playText(text, key, pace)}
            onDeleteMistake={handleDeleteMistake}
            onDeletePhrase={handleDeletePhrase}
            onStartMistakeDrill={() => handleSelectScenario("mistake-drill")}
          />
        </div>
      </div>

      {/* Mobile Drawer for Corrections & Phrasebook */}
      {mobilePanelOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#1C1917]/40 lg:hidden">
          <div className="flex h-full w-80 max-w-[90vw] flex-col bg-[#FBF9F5] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E7DFD3] px-4 py-3">
              <span className="text-xs font-bold text-[#1C1917]">
                Coach Notes
              </span>
              <button
                type="button"
                onClick={() => setMobilePanelOpen(false)}
                className="text-xs font-semibold text-[#D95D39]"
              >
                Close
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <SidePanel
                mistakes={mistakes}
                phrases={phrases}
                isPlayingKey={isPlayingKey}
                onPlayText={(text, key, pace) => playText(text, key, pace)}
                onDeleteMistake={handleDeleteMistake}
                onDeletePhrase={handleDeletePhrase}
                onStartMistakeDrill={() => {
                  setMobilePanelOpen(false);
                  handleSelectScenario("mistake-drill");
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        serverKeys={serverKeys}
        onPreviewVoice={(speaker) =>
          playText(
            "नमस्ते! मैं वाणी हूँ—चलो आज रोज़मर्रा की हिंदी बोलने की प्रैक्टिस करते हैं।",
            `preview-${speaker}`,
            settings.pace,
            speaker
          )
        }
        isPlayingKey={isPlayingKey}
      />
    </div>
  );
}
