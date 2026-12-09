export type LevelId = "beginner" | "bridge" | "intermediate" | "advanced";

export type LlmProvider = "sarvam" | "gemini" | "openai" | "anthropic";

export type TtsModel = "bulbul:v3" | "bulbul:v4-flash";

export interface CorrectionItem {
  whatYouSaid: string;
  nativeWayDevanagari: string;
  nativeWayHinglish: string;
  why: string;
}

export interface SuggestedReply {
  devanagari: string;
  hinglish: string;
  english: string;
}

export interface VocabHighlight {
  wordDevanagari: string;
  wordHinglish: string;
  meaning: string;
  exampleHinglish?: string;
}

export interface TutorTurnResponse {
  replyDevanagari: string;
  replyHinglish: string;
  replyEnglish: string;
  correction: CorrectionItem | null;
  suggestedReplies: SuggestedReply[];
  vocabHighlights: VocabHighlight[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  createdAt: number;
  // For user messages
  text?: string;
  // For assistant messages
  replyDevanagari?: string;
  replyHinglish?: string;
  replyEnglish?: string;
  correction?: CorrectionItem | null;
  suggestedReplies?: SuggestedReply[];
  vocabHighlights?: VocabHighlight[];
}

export interface Scenario {
  id: string;
  title: string;
  hindiTitle: string;
  emoji: string;
  tagline: string;
  persona: string;
  opening: {
    devanagari: string;
    hinglish: string;
    english: string;
  };
  starterHints: SuggestedReply[];
}

export interface VoiceOption {
  id: string;
  name: string;
  gender: "Female" | "Male";
  vibe: string;
}

export interface SavedPhrase {
  id: string;
  devanagari: string;
  hinglish: string;
  meaning: string;
  savedAt: number;
}

export interface MistakeRecord {
  id: string;
  whatYouSaid: string;
  nativeWayDevanagari: string;
  nativeWayHinglish: string;
  why: string;
  createdAt: number;
  practicedCount: number;
}

export interface TutorSettings {
  sarvamApiKey: string;
  llmProvider: LlmProvider;
  geminiApiKey: string;
  openaiApiKey: string;
  anthropicApiKey: string;
  ttsModel: TtsModel;
  speaker: string;
  v4Speaker: string;
  pace: number;
  level: LevelId;
  earFirstMode: boolean;
  showDevanagari: boolean;
  showHinglish: boolean;
  autoPlayAudio: boolean;
  handsFreeVad: boolean;
}

export interface ServerKeyStatus {
  sarvam: boolean;
  gemini: boolean;
  openai: boolean;
  anthropic: boolean;
}
