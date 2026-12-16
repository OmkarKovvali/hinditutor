import { z } from "zod";

export const LlmProviderSchema = z.enum([
  "sarvam",
  "gemini",
  "openai",
  "anthropic",
]);
export type LlmProvider = z.infer<typeof LlmProviderSchema>;

export const TtsModelSchema = z.enum(["bulbul:v3", "bulbul:v4-flash"]);
export type TtsModel = z.infer<typeof TtsModelSchema>;

export const CallBriefSchema = z.object({
  title: z.string().min(1).default("Everyday Hindi Practice"),
  level: z
    .enum(["beginner", "bridge", "intermediate", "advanced"])
    .default("bridge"),
  persona: z
    .string()
    .default(
      "Warm, witty, natural native Indian Hindi speaker and coach. Speak casual everyday Delhi/Mumbai Hindi, never formal textbook Hindi."
    ),
  focusMistakes: z.array(z.string()).default([]),
  vocabulary: z.array(z.string()).default([]),
  extraInstructions: z.string().default(""),
  speaker: z.string().default("priya"),
  ttsModel: TtsModelSchema.default("bulbul:v3"),
  pace: z.number().min(0.5).max(1.5).default(0.95),
  llmProvider: LlmProviderSchema.default("sarvam"),
  updatedAt: z.string().optional(),
});
export type CallBrief = z.infer<typeof CallBriefSchema>;

export const DEFAULT_CALL_BRIEF: CallBrief = CallBriefSchema.parse({});

export const TurnTimingsSchema = z.object({
  sttMs: z.number().optional(),
  llmFirstTokenMs: z.number().optional(),
  ttsFirstAudioMs: z.number().optional(),
  totalFirstAudioMs: z.number().optional(),
});
export type TurnTimings = z.infer<typeof TurnTimingsSchema>;

export const TranscriptTurnSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  timestamp: z.string(),
  latencyMs: z.number().optional(),
  timings: TurnTimingsSchema.optional(),
});
export type TranscriptTurn = z.infer<typeof TranscriptTurnSchema>;

export const SessionSummarySchema = z.object({
  sessionId: z.string(),
  briefTitle: z.string(),
  startedAt: z.string(),
  updatedAt: z.string(),
  turnCount: z.number(),
  lastLine: z.string(),
});
export type SessionSummary = z.infer<typeof SessionSummarySchema>;

export const FlashcardCategorySchema = z.enum([
  "verb-chunk",
  "gender-chunk",
  "ergative-ne",
  "pronoun-frame",
  "glue",
  "from-call",
]);
export type FlashcardCategory = z.infer<typeof FlashcardCategorySchema>;

export const FlashcardDraftSchema = z.object({
  front: z.string().min(1),
  devanagari: z.string().min(1),
  hinglish: z.string().min(1),
  note: z.string().default(""),
  category: FlashcardCategorySchema.default("from-call"),
});
export type FlashcardDraft = z.infer<typeof FlashcardDraftSchema>;

export const MochiReviewSnapshotSchema = z.object({
  cardId: z.string(),
  front: z.string(),
  backSummary: z.string(),
  tags: z.array(z.string()).default([]),
  reviewCount: z.number().default(0),
  lastRemembered: z.boolean().optional(),
  lastReviewedAt: z.string().optional(),
});
export type MochiReviewSnapshot = z.infer<typeof MochiReviewSnapshotSchema>;

export const LearnerMemorySchema = z.object({
  mochiDeckId: z.string().optional(),
  mochiDeckName: z.string().default("Vaani · Spoken Hindi"),
  lastSessionId: z.string().optional(),
  lastSessionSummary: z.string().default(""),
  masteredChunks: z.array(z.string()).default([]),
  weakChunks: z.array(z.string()).default([]),
  mochiCards: z.array(MochiReviewSnapshotSchema).default([]),
  lastSyncedAt: z.string().optional(),
});
export type LearnerMemory = z.infer<typeof LearnerMemorySchema>;

export const DEFAULT_LEARNER_MEMORY: LearnerMemory = LearnerMemorySchema.parse(
  {}
);

export const TargetHindiPhraseSchema = z.object({
  devanagari: z.string().min(1),
  hinglish: z.string().default(""),
});
export type TargetHindiPhrase = z.infer<typeof TargetHindiPhraseSchema>;

// WebSocket events: Web Orb -> Voice Relay
export const ClientToRelayEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start_call"),
    sessionId: z.string().optional(),
  }),
  z.object({
    type: z.literal("user_audio"),
    audioBase64: z.string().min(1),
    mimeType: z.string().default("audio/webm"),
  }),
  z.object({
    type: z.literal("user_text"),
    text: z.string().min(1),
  }),
  z.object({
    type: z.literal("replay_phrase"),
    text: z.string().min(1),
    pace: z.number().min(0.5).max(1.5).optional(),
    turnId: z.string().optional(),
  }),
  z.object({
    type: z.literal("barge_in"),
  }),
  z.object({
    type: z.literal("end_call"),
  }),
]);
export type ClientToRelayEvent = z.infer<typeof ClientToRelayEventSchema>;

// WebSocket events: Voice Relay -> Web Orb
export const RelayToClientEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("call_ready"),
    sessionId: z.string(),
    brief: CallBriefSchema,
  }),
  z.object({
    type: z.literal("state"),
    state: z.enum(["idle", "listening", "transcribing", "thinking", "speaking"]),
  }),
  z.object({
    type: z.literal("user_transcript"),
    turnId: z.string(),
    text: z.string(),
  }),
  z.object({
    type: z.literal("assistant_text_delta"),
    turnId: z.string(),
    delta: z.string(),
    fullText: z.string(),
  }),
  z.object({
    type: z.literal("audio_chunk"),
    turnId: z.string(),
    chunkIndex: z.number(),
    audioBase64: z.string(),
    mimeType: z.string(),
    firstAudioLatencyMs: z.number().optional(),
  }),
  z.object({
    type: z.literal("turn_complete"),
    turnId: z.string(),
    fullText: z.string(),
    firstAudioLatencyMs: z.number().optional(),
    targetPhrases: z.array(TargetHindiPhraseSchema).optional(),
  }),
  z.object({
    type: z.literal("barge_in_ack"),
  }),
  z.object({
    type: z.literal("error"),
    message: z.string(),
  }),
]);
export type RelayToClientEvent = z.infer<typeof RelayToClientEventSchema>;

export const VOICE_RELAY_PORT = 3001;
export const WEB_APP_PORT = 3000;
