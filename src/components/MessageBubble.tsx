"use client";

import { useState } from "react";
import {
  Bookmark,
  Check,
  Eye,
  EyeOff,
  Play,
  Sparkles,
  Turtle,
  Volume2,
} from "lucide-react";
import { ChatMessage, TutorSettings, VocabHighlight } from "@/lib/types";

interface MessageBubbleProps {
  message: ChatMessage;
  settings: TutorSettings;
  isPlayingKey: string | null;
  onPlayText: (text: string, playKey: string, paceOverride?: number) => void;
  onSavePhrase: (item: VocabHighlight) => void;
  savedDevanagariSet: Set<string>;
}

export function MessageBubble({
  message,
  settings,
  isPlayingKey,
  onPlayText,
  onSavePhrase,
  savedDevanagariSet,
}: MessageBubbleProps) {
  const [revealed, setRevealed] = useState(!settings.earFirstMode);
  const [showEnglish, setShowEnglish] = useState(false);

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-2xl rounded-br-md bg-[#1C1917] px-4 py-3 text-[#FAF7F2] shadow-sm">
          <p className="font-hindi text-[15px] leading-relaxed">{message.text}</p>
        </div>
      </div>
    );
  }

  const normalKey = `${message.id}-normal`;
  const slowKey = `${message.id}-slow`;
  const correctionKey = `${message.id}-corr`;

  const isRevealed = !settings.earFirstMode || revealed;

  return (
    <div className="flex flex-col items-start gap-2.5">
      {/* Main teacher bubble */}
      <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-[#E7DFD3] bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
        {/* Audio controls bar */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                message.replyDevanagari &&
                onPlayText(message.replyDevanagari, normalKey)
              }
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                isPlayingKey === normalKey
                  ? "bg-[#D95D39] text-white"
                  : "bg-[#F5EFE6] text-[#57534E] hover:bg-[#EDE3D5] hover:text-[#1C1917]"
              }`}
              title="Play at normal speed"
            >
              {isPlayingKey === normalKey ? (
                <Volume2 className="h-3.5 w-3.5 animate-pulse" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span>{isPlayingKey === normalKey ? "Speaking…" : "Listen"}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                message.replyDevanagari &&
                onPlayText(message.replyDevanagari, slowKey, 0.76)
              }
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                isPlayingKey === slowKey
                  ? "bg-[#D95D39] text-white"
                  : "bg-[#F5EFE6] text-[#57534E] hover:bg-[#EDE3D5] hover:text-[#1C1917]"
              }`}
              title="Play slowly (0.76x) to catch every syllable"
            >
              <Turtle className="h-3.5 w-3.5" />
              <span>Slow</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {settings.earFirstMode && (
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-[#78716C] hover:bg-[#F5EFE6] hover:text-[#1C1917]"
              >
                {isRevealed ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" /> Hide text
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" /> Peek text
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowEnglish((s) => !s)}
              className="rounded-full px-2 py-1 text-xs font-medium text-[#78716C] hover:bg-[#F5EFE6] hover:text-[#1C1917]"
            >
              {showEnglish ? "Hide English" : "Meaning"}
            </button>
          </div>
        </div>

        {/* Devanagari & Hinglish text */}
        <div
          className={`space-y-1.5 transition ${
            !isRevealed ? "select-none blur-[6px] cursor-pointer" : ""
          }`}
          onClick={() => {
            if (!isRevealed) setRevealed(true);
          }}
        >
          {settings.showDevanagari && message.replyDevanagari && (
            <p className="font-hindi text-[17px] font-medium text-[#1C1917]">
              {message.replyDevanagari}
            </p>
          )}
          {settings.showHinglish && message.replyHinglish && (
            <p className="text-[14px] text-[#57534E]">{message.replyHinglish}</p>
          )}
        </div>

        {/* Optional English meaning */}
        {showEnglish && message.replyEnglish && (
          <p className="mt-2 border-t border-[#F0E9DE] pt-2 text-[13px] italic text-[#78716C]">
            {message.replyEnglish}
          </p>
        )}

        {/* Vocab highlights */}
        {message.vocabHighlights && message.vocabHighlights.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F3EDE3] pt-2.5">
            {message.vocabHighlights.map((v, idx) => {
              const saved = savedDevanagariSet.has(v.wordDevanagari);
              return (
                <button
                  key={`${v.wordDevanagari}-${idx}`}
                  type="button"
                  onClick={() => onSavePhrase(v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                    saved
                      ? "border-[#2D6A4F]/30 bg-[#EDF6F0] text-[#2D6A4F]"
                      : "border-[#E7DFD3] bg-[#FAF7F2] text-[#44403C] hover:border-[#D95D39]/50 hover:bg-[#FFF5F1]"
                  }`}
                  title={saved ? "Saved in Phrasebook" : "Save to Phrasebook"}
                >
                  <span className="font-hindi font-medium">{v.wordDevanagari}</span>
                  <span className="text-[#78716C]">({v.wordHinglish})</span>
                  <span className="text-[#A8A29E]">·</span>
                  <span>{v.meaning}</span>
                  {saved ? (
                    <Check className="h-3 w-3 text-[#2D6A4F]" />
                  ) : (
                    <Bookmark className="h-3 w-3 text-[#A8A29E]" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Coach Correction Card */}
      {message.correction && (
        <div className="max-w-[90%] rounded-xl border border-[#C6E0D0] bg-[#F2F9F4] px-3.5 py-2.5 text-sm">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#2D6A4F]">
              <Sparkles className="h-3.5 w-3.5" />
              Native Tip — Say it like this
            </span>
            <button
              type="button"
              onClick={() =>
                onPlayText(
                  message.correction!.nativeWayDevanagari,
                  correctionKey,
                  0.88
                )
              }
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                isPlayingKey === correctionKey
                  ? "bg-[#2D6A4F] text-white"
                  : "bg-white text-[#2D6A4F] ring-1 ring-[#2D6A4F]/25 hover:bg-[#E4F3EA]"
              }`}
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Hear &amp; Repeat</span>
            </button>
          </div>
          {message.correction.whatYouSaid && (
            <p className="text-xs text-[#78716C] line-through">
              {message.correction.whatYouSaid}
            </p>
          )}
          <p className="font-hindi mt-0.5 text-[15px] font-semibold text-[#1B4332]">
            {message.correction.nativeWayDevanagari}
          </p>
          {message.correction.nativeWayHinglish && (
            <p className="text-xs text-[#2D6A4F]">
              {message.correction.nativeWayHinglish}
            </p>
          )}
          <p className="mt-1 text-xs text-[#44403C]">{message.correction.why}</p>
        </div>
      )}
    </div>
  );
}
