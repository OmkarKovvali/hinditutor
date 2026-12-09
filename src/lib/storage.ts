import { MistakeRecord, SavedPhrase, TutorSettings } from "./types";

const KEYS = {
  settings: "vaani_settings_v1",
  phrases: "vaani_phrases_v1",
  mistakes: "vaani_mistakes_v1",
  stats: "vaani_stats_v1",
};

export const DEFAULT_SETTINGS: TutorSettings = {
  sarvamApiKey: "",
  llmProvider: "sarvam",
  geminiApiKey: "",
  openaiApiKey: "",
  anthropicApiKey: "",
  ttsModel: "bulbul:v3",
  speaker: "priya",
  v4Speaker: "shubh_enhi_ads",
  pace: 0.95,
  level: "bridge",
  earFirstMode: false,
  showDevanagari: true,
  showHinglish: true,
  autoPlayAudio: true,
  handsFreeVad: false,
};

export interface PracticeStats {
  totalTurns: number;
  todayTurns: number;
  lastActiveDate: string;
  streakDays: number;
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function loadSettings(): TutorSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: TutorSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // ignore storage quota issues
  }
}

export function loadPhrases(): SavedPhrase[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEYS.phrases);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function savePhrases(phrases: SavedPhrase[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEYS.phrases, JSON.stringify(phrases));
  } catch {
    // ignore
  }
}

export function loadMistakes(): MistakeRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEYS.mistakes);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveMistakes(mistakes: MistakeRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEYS.mistakes, JSON.stringify(mistakes));
  } catch {
    // ignore
  }
}

export function loadStats(): PracticeStats {
  const today = todayStr();
  const fallback: PracticeStats = {
    totalTurns: 0,
    todayTurns: 0,
    lastActiveDate: today,
    streakDays: 0,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(KEYS.stats);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as PracticeStats;
    if (parsed.lastActiveDate !== today) {
      return { ...parsed, todayTurns: 0 };
    }
    return parsed;
  } catch {
    return fallback;
  }
}

export function recordTurnStat(prev: PracticeStats): PracticeStats {
  const today = todayStr();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let streakDays = prev.streakDays;
  if (prev.lastActiveDate === today) {
    streakDays = Math.max(1, prev.streakDays);
  } else if (prev.lastActiveDate === yesterday) {
    streakDays = prev.streakDays + 1;
  } else {
    streakDays = 1;
  }
  const next: PracticeStats = {
    totalTurns: prev.totalTurns + 1,
    todayTurns: prev.lastActiveDate === today ? prev.todayTurns + 1 : 1,
    lastActiveDate: today,
    streakDays,
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(KEYS.stats, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}
