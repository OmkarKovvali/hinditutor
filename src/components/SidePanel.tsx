"use client";

import { useState } from "react";
import { Bookmark, Play, Sparkles, Trash2, Turtle } from "lucide-react";
import { MistakeRecord, SavedPhrase } from "@/lib/types";

interface SidePanelProps {
  mistakes: MistakeRecord[];
  phrases: SavedPhrase[];
  isPlayingKey: string | null;
  onPlayText: (text: string, playKey: string, paceOverride?: number) => void;
  onDeleteMistake: (id: string) => void;
  onDeletePhrase: (id: string) => void;
  onStartMistakeDrill: () => void;
}

export function SidePanel({
  mistakes,
  phrases,
  isPlayingKey,
  onPlayText,
  onDeleteMistake,
  onDeletePhrase,
  onStartMistakeDrill,
}: SidePanelProps) {
  const [tab, setTab] = useState<"mistakes" | "phrases">("mistakes");

  return (
    <aside className="flex h-full flex-col border-l border-[#E7DFD3] bg-[#FBF9F5]">
      {/* Tabs */}
      <div className="flex border-b border-[#E7DFD3] px-3 pt-3">
        <button
          type="button"
          onClick={() => setTab("mistakes")}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
            tab === "mistakes"
              ? "border-[#D95D39] text-[#1C1917]"
              : "border-transparent text-[#78716C] hover:text-[#1C1917]"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Corrections</span>
          {mistakes.length > 0 && (
            <span className="rounded-full bg-[#EFE7DB] px-1.5 py-0.5 text-[10px] text-[#57534E]">
              {mistakes.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab("phrases")}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
            tab === "phrases"
              ? "border-[#D95D39] text-[#1C1917]"
              : "border-transparent text-[#78716C] hover:text-[#1C1917]"
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Phrasebook</span>
          {phrases.length > 0 && (
            <span className="rounded-full bg-[#EFE7DB] px-1.5 py-0.5 text-[10px] text-[#57534E]">
              {phrases.length}
            </span>
          )}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {tab === "mistakes" ? (
          mistakes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DFD6C7] bg-white/60 p-4 text-center">
              <p className="text-xs font-medium text-[#57534E]">
                No corrections yet
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#78716C]">
                Start speaking Hindi! Whenever Vaani catches a more natural way
                to say something, it lands here so you can replay and shadow it.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onStartMistakeDrill}
                className="w-full rounded-xl bg-[#D95D39] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#C34E2C]"
              >
                🎯 Drill These Mistakes in Conversation
              </button>

              {mistakes.map((m) => {
                const playKey = `m-${m.id}`;
                const slowKey = `m-slow-${m.id}`;
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-[#E7DFD3] bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] text-[#A8A29E] line-through">
                        {m.whatYouSaid}
                      </p>
                      <button
                        type="button"
                        onClick={() => onDeleteMistake(m.id)}
                        className="text-[#C7BEB2] hover:text-[#D95D39]"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="font-hindi mt-0.5 text-sm font-semibold text-[#1B4332]">
                      {m.nativeWayDevanagari}
                    </p>
                    <p className="text-xs text-[#2D6A4F]">
                      {m.nativeWayHinglish}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-[#57534E]">
                      {m.why}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onPlayText(m.nativeWayDevanagari, playKey)
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isPlayingKey === playKey
                            ? "bg-[#D95D39] text-white"
                            : "bg-[#F5EFE6] text-[#44403C] hover:bg-[#EAE0D2]"
                        }`}
                      >
                        <Play className="h-2.5 w-2.5 fill-current" /> Play
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onPlayText(m.nativeWayDevanagari, slowKey, 0.76)
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isPlayingKey === slowKey
                            ? "bg-[#D95D39] text-white"
                            : "bg-[#F5EFE6] text-[#44403C] hover:bg-[#EAE0D2]"
                        }`}
                      >
                        <Turtle className="h-2.5 w-2.5" /> Slow
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : phrases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFD6C7] bg-white/60 p-4 text-center">
            <p className="text-xs font-medium text-[#57534E]">
              Your Phrasebook is empty
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#78716C]">
              Tap any highlighted word pill under Vaani&apos;s replies to save
              it here and replay native pronunciation anytime.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {phrases.map((p) => {
              const playKey = `p-${p.id}`;
              const slowKey = `p-slow-${p.id}`;
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#E7DFD3] bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-hindi text-sm font-semibold text-[#1C1917]">
                        {p.devanagari}
                      </p>
                      <p className="text-xs text-[#78716C]">{p.hinglish}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeletePhrase(p.id)}
                      className="text-[#C7BEB2] hover:text-[#D95D39]"
                      title="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[#44403C]">{p.meaning}</p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPlayText(p.devanagari, playKey)}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        isPlayingKey === playKey
                          ? "bg-[#D95D39] text-white"
                          : "bg-[#F5EFE6] text-[#44403C] hover:bg-[#EAE0D2]"
                      }`}
                    >
                      <Play className="h-2.5 w-2.5 fill-current" /> Play
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlayText(p.devanagari, slowKey, 0.76)}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        isPlayingKey === slowKey
                          ? "bg-[#D95D39] text-white"
                          : "bg-[#F5EFE6] text-[#44403C] hover:bg-[#EAE0D2]"
                      }`}
                    >
                      <Turtle className="h-2.5 w-2.5" /> Slow
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
