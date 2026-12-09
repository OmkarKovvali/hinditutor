"use client";

import { CheckCircle2, Play, X } from "lucide-react";
import { BULBUL_V3_VOICES } from "@/lib/scenarios";
import { LlmProvider, ServerKeyStatus, TutorSettings } from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: TutorSettings;
  onChange: (patch: Partial<TutorSettings>) => void;
  serverKeys: ServerKeyStatus;
  onPreviewVoice: (speaker: string) => void;
  isPlayingKey: string | null;
}

const PROVIDERS: { id: LlmProvider; label: string; note: string }[] = [
  { id: "sarvam", label: "Sarvam 105B (Default)", note: "Uses your Sarvam key" },
  { id: "gemini", label: "Gemini 2.5 Flash", note: "Fast + great Hindi nuance" },
  { id: "openai", label: "OpenAI GPT-4o Mini", note: "Uses OpenAI key" },
  { id: "anthropic", label: "Claude Sonnet", note: "Uses Anthropic key" },
];

export function SettingsModal({
  open,
  onClose,
  settings,
  onChange,
  serverKeys,
  onPreviewVoice,
  isPlayingKey,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E7DFD3] bg-[#FAF7F2] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7DFD3] bg-white px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#1C1917]">
              Tutor &amp; Voice Settings
            </h2>
            <p className="text-xs text-[#78716C]">
              Customize your Sarvam Bulbul teacher voice, speed, and display
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#F5EFE6] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Voice Persona */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
                Sarvam Hindi Teacher Voice ({settings.ttsModel})
              </label>
              <div className="flex rounded-lg border border-[#E7DFD3] bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChange({ ttsModel: "bulbul:v3" })}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    settings.ttsModel === "bulbul:v3"
                      ? "bg-[#1C1917] text-white"
                      : "text-[#57534E]"
                  }`}
                >
                  bulbul:v3
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ttsModel: "bulbul:v4-flash" })}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    settings.ttsModel === "bulbul:v4-flash"
                      ? "bg-[#1C1917] text-white"
                      : "text-[#57534E]"
                  }`}
                >
                  bulbul:v4-flash
                </button>
              </div>
            </div>

            {settings.ttsModel === "bulbul:v3" ? (
              <div className="grid grid-cols-2 gap-2">
                {BULBUL_V3_VOICES.map((v) => {
                  const selected = settings.speaker === v.id;
                  const previewing = isPlayingKey === `preview-${v.id}`;
                  return (
                    <div
                      key={v.id}
                      onClick={() => onChange({ speaker: v.id })}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 transition ${
                        selected
                          ? "border-[#D95D39] bg-[#FFF6F2]"
                          : "border-[#E7DFD3] bg-white hover:border-[#D4C8B8]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1C1917]">
                          {v.name}{" "}
                          <span className="font-normal text-[#A8A29E]">
                            · {v.gender}
                          </span>
                        </p>
                        <p className="truncate text-[11px] text-[#78716C]">
                          {v.vibe}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewVoice(v.id);
                        }}
                        className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${
                          previewing
                            ? "bg-[#D95D39] text-white"
                            : "bg-[#F5EFE6] text-[#44403C] hover:bg-[#EADFD0]"
                        }`}
                        title={`Preview ${v.name}`}
                      >
                        <Play className="h-3 w-3 fill-current" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-[#E7DFD3] bg-white p-3">
                <label className="text-xs font-medium text-[#44403C]">
                  Bulbul v4 Flash Persona ID
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={settings.v4Speaker}
                    onChange={(e) => onChange({ v4Speaker: e.target.value })}
                    placeholder="e.g. shubh_enhi_ads"
                    className="flex-1 rounded-lg border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs outline-none focus:border-[#D95D39]"
                  />
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(settings.v4Speaker)}
                    className="rounded-lg bg-[#D95D39] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#C34E2C]"
                  >
                    Test
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Speaking Pace */}
          <section>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
                Speaking Pace
              </label>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#1C1917] ring-1 ring-[#E7DFD3]">
                {settings.pace.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.2}
              step={0.05}
              value={settings.pace}
              onChange={(e) => onChange({ pace: parseFloat(e.target.value) })}
              className="w-full accent-[#D95D39]"
            />
            <div className="flex justify-between text-[11px] text-[#78716C]">
              <span>0.70× Slow learner</span>
              <span>0.95× Natural tutor</span>
              <span>1.20× Fast native</span>
            </div>
          </section>

          {/* Learning Experience Toggles */}
          <section className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Practice Preferences
            </label>
            {[
              {
                key: "autoPlayAudio" as const,
                title: "Auto-play teacher voice",
                desc: "Immediately speak Vaani's reply aloud via Sarvam Bulbul",
              },
              {
                key: "earFirstMode" as const,
                title: "Ear-First Immersion Mode",
                desc: "Blur teacher text until you tap to peek — trains real listening",
              },
              {
                key: "handsFreeVad" as const,
                title: "Hands-Free Auto-Stop",
                desc: "Automatically stops recording after 1.5s of silence",
              },
              {
                key: "showDevanagari" as const,
                title: "Show Devanagari script (हिंदी)",
                desc: "Display native Hindi script in replies",
              },
              {
                key: "showHinglish" as const,
                title: "Show Romanized Hinglish",
                desc: "Display easy-to-read phonetic spelling underneath",
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E7DFD3] bg-white px-3.5 py-2.5"
              >
                <div>
                  <p className="text-xs font-semibold text-[#1C1917]">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-[#78716C]">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings[item.key]}
                  onChange={(e) => onChange({ [item.key]: e.target.checked })}
                  className="h-4 w-4 accent-[#D95D39]"
                />
              </label>
            ))}
          </section>

          {/* LLM Brain & API Keys */}
          <section className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Conversation Brain &amp; Keys
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange({ llmProvider: p.id })}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    settings.llmProvider === p.id
                      ? "border-[#D95D39] bg-[#FFF6F2]"
                      : "border-[#E7DFD3] bg-white hover:border-[#D4C8B8]"
                  }`}
                >
                  <p className="text-xs font-semibold text-[#1C1917]">
                    {p.label}
                  </p>
                  <p className="text-[11px] text-[#78716C]">{p.note}</p>
                </button>
              ))}
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#E7DFD3] bg-white p-3.5">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#1C1917]">
                    Sarvam API Key (STT + TTS + Sarvam 105B)
                  </span>
                  {serverKeys.sarvam && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2D6A4F]">
                      <CheckCircle2 className="h-3 w-3" /> Loaded from .env.local
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={settings.sarvamApiKey}
                  onChange={(e) => onChange({ sarvamApiKey: e.target.value })}
                  placeholder={
                    serverKeys.sarvam
                      ? "Using server .env.local key (optional override)"
                      : "sk_..."
                  }
                  className="w-full rounded-lg border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs outline-none focus:border-[#D95D39]"
                />
              </div>

              {settings.llmProvider !== "sarvam" && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs font-medium capitalize text-[#1C1917]">
                      {settings.llmProvider} API Key
                    </span>
                    {serverKeys[settings.llmProvider] && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2D6A4F]">
                        <CheckCircle2 className="h-3 w-3" /> Loaded from .env.local
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={
                      settings.llmProvider === "gemini"
                        ? settings.geminiApiKey
                        : settings.llmProvider === "openai"
                        ? settings.openaiApiKey
                        : settings.anthropicApiKey
                    }
                    onChange={(e) => {
                      if (settings.llmProvider === "gemini")
                        onChange({ geminiApiKey: e.target.value });
                      else if (settings.llmProvider === "openai")
                        onChange({ openaiApiKey: e.target.value });
                      else onChange({ anthropicApiKey: e.target.value });
                    }}
                    placeholder={`Optional override for ${settings.llmProvider} key`}
                    className="w-full rounded-lg border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs outline-none focus:border-[#D95D39]"
                  />
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[#E7DFD3] bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E2B]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
