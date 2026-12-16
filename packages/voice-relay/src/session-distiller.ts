import {
  FlashcardDraft,
  FlashcardDraftSchema,
  TranscriptTurn,
} from "@hinditutor/contracts";
import { loadLearnerMemory, saveLearnerMemory } from "./memory-store.js";
import { pullMochiDeckSnapshot, pushCardsToMochi } from "./mochi.js";

interface DistillOutput {
  summary: string;
  masteredChunks: string[];
  weakChunks: string[];
  flashcards: FlashcardDraft[];
}

function parseDistillJson(raw: string): DistillOutput | null {
  try {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1) return null;
    const obj = JSON.parse(cleaned.slice(start, end + 1)) as Partial<DistillOutput>;
    const cards: FlashcardDraft[] = [];
    if (Array.isArray(obj.flashcards)) {
      for (const c of obj.flashcards.slice(0, 6)) {
        const parsed = FlashcardDraftSchema.safeParse(c);
        if (parsed.success) cards.push(parsed.data);
      }
    }
    return {
      summary: typeof obj.summary === "string" ? obj.summary.trim() : "",
      masteredChunks: Array.isArray(obj.masteredChunks)
        ? obj.masteredChunks.filter((x): x is string => typeof x === "string")
        : [],
      weakChunks: Array.isArray(obj.weakChunks)
        ? obj.weakChunks.filter((x): x is string => typeof x === "string")
        : [],
      flashcards: cards,
    };
  } catch {
    return null;
  }
}

export function extractAnthropicText(
  content?: { type?: string; text?: string }[]
): string | null {
  if (!Array.isArray(content)) return null;
  const textBlock = content.find(
    (b) => (b.type === "text" || b.type === undefined) && typeof b.text === "string" && b.text.trim().length > 0
  );
  return textBlock?.text ?? null;
}

async function callDistillerLlm(transcriptText: string): Promise<string | null> {
  const prompt = `Distill this Hindi tutoring voice session for a Telugu + English speaker into structured JSON for long-term memory + Mochi flashcards.
Return ONLY valid JSON:
{
  "summary": "2-3 crisp sentences summarizing what was practiced, what clicked, and exact place we left off so the next call can continue seamlessly",
  "masteredChunks": ["Hindi chunks the learner produced cleanly"],
  "weakChunks": ["Hindi chunks/patterns the learner stumbled on or still needs to drill"],
  "flashcards": [
    {
      "front": "Short natural English cue (e.g. 'Where can I find good coffee?')",
      "devanagari": "अच्छी कॉफ़ी कहाँ मिलेगी?",
      "hinglish": "Achhi coffee kahaan milegi?",
      "note": "1 short line: gender/ergative-ne/Telugu anchor",
      "category": "verb-chunk | gender-chunk | ergative-ne | pronoun-frame | glue | from-call"
    }
  ]
}
Keep flashcards to 2-5 high-value chunks actually practiced in this session (never isolated random nouns; always gender-marked or usable verb/pronoun chunks).

TRANSCRIPT:
${transcriptText.slice(-8000)}`;

  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 2048,
        thinking: { type: "disabled" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        content?: { type?: string; text?: string }[];
      };
      const extracted = extractAnthropicText(data.content);
      if (extracted) return extracted;
    } else {
      console.error(
        `[session-distiller] Anthropic error (${res.status}): ${(await res.text()).slice(0, 200)}`
      );
    }
  }

  const sarvamKey = process.env.SARVAM_API_KEY?.trim();
  if (sarvamKey) {
    const res = await fetch("https://api.sarvam.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": sarvamKey,
      },
      body: JSON.stringify({
        model: "sarvam-105b-conversations",
        max_tokens: 1400,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return data.choices?.[0]?.message?.content || null;
    }
  }

  return null;
}

function dedupeRecent(items: string[], max = 25): string[] {
  return Array.from(new Set(items.map((s) => s.trim()).filter(Boolean))).slice(
    0,
    max
  );
}

/**
 * Automatically distills a finished Vaani session into `data/learner-memory.json`
 * and pushes clean, deduplicated flashcards into the `Vaani · Spoken Hindi` Mochi deck.
 */
export async function distillSessionToMemoryAndMochi(
  sessionId: string,
  turns: TranscriptTurn[]
): Promise<{
  summary: string;
  mochiCreated: number;
  mochiSkipped: number;
} | null> {
  if (turns.length < 2) return null;

  const transcriptText = turns
    .map((t) => `${t.role === "user" ? "Learner" : "Vaani"}: ${t.text}`)
    .join("\n");

  const raw = await callDistillerLlm(transcriptText);
  const distilled = raw ? parseDistillJson(raw) : null;
  if (!distilled) return null;

  const current = loadLearnerMemory();
  const pushResult = await pushCardsToMochi(
    distilled.flashcards,
    current.mochiDeckName
  ).catch((err) => {
    console.error("[session-distiller] Mochi push failed:", err);
    return null;
  });

  const snapshot = await pullMochiDeckSnapshot(current.mochiDeckName).catch(
    (err) => {
      console.error("[session-distiller] Mochi pull failed:", err);
      return null;
    }
  );

  saveLearnerMemory({
    mochiDeckId: snapshot?.deckId || pushResult?.deckId || current.mochiDeckId,
    lastSessionId: sessionId,
    lastSessionSummary: distilled.summary || current.lastSessionSummary,
    masteredChunks: dedupeRecent([
      ...distilled.masteredChunks,
      ...current.masteredChunks,
    ]),
    weakChunks: dedupeRecent([...distilled.weakChunks, ...current.weakChunks]),
    mochiCards: snapshot?.cards || current.mochiCards,
  });

  return {
    summary: distilled.summary,
    mochiCreated: pushResult?.created ?? 0,
    mochiSkipped: pushResult?.skipped ?? 0,
  };
}

/**
 * Pulls latest Mochi deck + review history into `data/learner-memory.json`
 * so Vaani immediately knows what the learner reviewed offline on the treadmill.
 */
export async function syncMochiIntoLearnerMemory(): Promise<number> {
  const current = loadLearnerMemory();
  const snapshot = await pullMochiDeckSnapshot(current.mochiDeckName).catch(
    () => null
  );
  if (!snapshot) return current.mochiCards.length;

  saveLearnerMemory({
    mochiDeckId: snapshot.deckId,
    mochiCards: snapshot.cards,
  });
  return snapshot.cards.length;
}
