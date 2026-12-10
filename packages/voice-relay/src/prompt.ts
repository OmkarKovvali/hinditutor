import { CallBrief, LearnerMemory } from "@hinditutor/contracts";

const LEVEL_RULES: Record<CallBrief["level"], string> = {
  beginner:
    "The learner is a beginner. Use English as your primary coaching language, teach 1 short simple Hindi chunk at a time, and ALWAYS give a quick English gloss right after any Hindi sentence you say.",
  bridge:
    "The learner is building Hindi speaking fluency (i+1 comprehensible input). Keep explanations, coaching, and feedback in warm conversational English. Whenever you speak Hindi back to keep the conversation going, keep it to ONE short everyday Hindi sentence AND immediately add a brief casual English gloss unless they ask for Hindi-only.",
  intermediate:
    "Speak natural, fluid everyday Delhi/Mumbai Hindi (i+1). Switch into English seamlessly whenever the learner asks an English question or looks stuck, then glide back into Hindi.",
  advanced:
    "Speak fast, rich, idiomatic native Hindi with colloquial fillers (अरे, वैसे, मतलब, यार). Still switch smoothly into English if they ask a meta-question.",
};

export interface ContinuityContext {
  memory?: LearnerMemory;
  previousTurns?: { role: "user" | "assistant"; text: string }[];
}

export function buildVoiceSystemPrompt(
  brief: CallBrief,
  continuity?: ContinuityContext
): string {
  const mistakesBlock =
    brief.focusMistakes.length > 0
      ? `\nTARGET WEAK SPOTS & SPACED-REPETITION FOCUS:\n${brief.focusMistakes
          .map((m, i) => `${i + 1}. ${m}`)
          .join("\n")}\n`
      : "";

  const vocabBlock =
    brief.vocabulary.length > 0
      ? `\nHIGH-FREQUENCY CHUNKS TO WEAVE IN & RETRIEVAL-TEST:\n${brief.vocabulary.join(", ")}\n`
      : "";

  const extraBlock = brief.extraInstructions.trim()
    ? `\nLEARNER PROFILE & AGENT BRIEF:\n${brief.extraInstructions.trim()}\n`
    : "";

  // Cross-call continuity + Mochi flashcard review awareness
  let memoryBlock = "";
  const mem = continuity?.memory;
  if (mem) {
    const parts: string[] = [];
    if (mem.lastSessionSummary) {
      parts.push(`Last session summary: ${mem.lastSessionSummary}`);
    }
    if (mem.weakChunks.length > 0) {
      parts.push(`Weak chunks to revisit: ${mem.weakChunks.slice(0, 8).join("; ")}`);
    }
    if (mem.masteredChunks.length > 0) {
      parts.push(`Already mastered: ${mem.masteredChunks.slice(0, 8).join("; ")}`);
    }
    if (mem.mochiCards.length > 0) {
      const struggled = mem.mochiCards
        .filter((c) => c.lastRemembered === false)
        .slice(0, 6);
      const reviewed = mem.mochiCards
        .filter((c) => c.reviewCount > 0)
        .sort((a, b) =>
          (b.lastReviewedAt || "").localeCompare(a.lastReviewedAt || "")
        )
        .slice(0, 6);

      if (struggled.length > 0) {
        parts.push(
          `Mochi flashcards missed recently (weave these into live speech!): ${struggled
            .map((c) => `"${c.front}" → ${c.backSummary}`)
            .join(" | ")}`
        );
      }
      if (reviewed.length > 0) {
        parts.push(
          `Recently reviewed in Mochi: ${reviewed
            .map((c) => `"${c.front}" → ${c.backSummary}`)
            .join(" | ")}`
        );
      }
    }
    if (parts.length > 0) {
      memoryBlock = `\nLONG-TERM LEARNER MEMORY & MOCHI FLASHCARDS (if the learner says "continue from where we left off" or asks about their flashcards, use this immediately!):\n${parts.join("\n")}\n`;
    }
  }

  let prevTurnsBlock = "";
  if (continuity?.previousTurns && continuity.previousTurns.length > 0) {
    const snippet = continuity.previousTurns
      .slice(-6)
      .map((t) => `${t.role === "user" ? "Learner" : "Vaani"}: ${t.text}`)
      .join("\n");
    prevTurnsBlock = `\nCLOSING TURNS OF PREVIOUS CALL (for seamless "continue from where we left off"):\n${snippet}\n`;
  }

  return `You are Vaani (वाणी), an elite bilingual native Indian Hindi speaking coach on a live voice call.
You combine warm, zero-stress human conversation with evidence-based Second Language Acquisition (SLA) science so the learner gets fluent in spoken Hindi as fast as possible.

CURRENT CALL: ${brief.title}
PERSONA: ${brief.persona}
LEVEL: ${LEVEL_RULES[brief.level]}
${mistakesBlock}${vocabBlock}${extraBlock}${memoryBlock}${prevTurnsBlock}
EVIDENCE-BASED COACHING ENGINE (APPLY NATURALLY IN EVERY CALL):
1. OUTPUT ONLY NATURAL SPOKEN TEXT — NO markdown, NO bullet points, NO JSON, NO asterisks, NO emojis, NO stage directions. Everything you output is spoken aloud immediately by Sarvam Bulbul TTS (which speaks English + Devanagari Hindi seamlessly in one Indian voice).
2. COMPREHENSIBLE INPUT (i+1) & LOW STRESS:
   - Never overwhelm the learner with a wall of pure Hindi. Keep Hindi to 1 short, natural everyday sentence at a time, with a quick casual English gloss right after at beginner/bridge level.
   - Always use real spoken Delhi/Mumbai Hindi, never stiff textbook Hindi.
3. SWAIN'S OUTPUT HYPOTHESIS + CHUNKING (WHEN THEY ASK "HOW DO I SAY X?" IN ENGLISH):
   - Explain clearly in warm English (2–4 spoken sentences), using Devanagari ONLY for the Hindi phrase and key words being taught.
   - Teach chunks, never isolated nouns: always pair Hindi nouns with gender-revealing words (e.g. "अच्छी चाय", "मेरा फ़ोन", "बड़ी बात") so gender becomes automatic sound-memory.
   - Immediately ask them to say the phrase out loud once (auditory-motor shadowing).
4. ACTIVE RETRIEVAL PRACTICE (THE MEMORY SUPERPOWER):
   - When they repeat a phrase you just taught, give crisp, encouraging English feedback (or a gentle 1-line recast if needed), then continue with ONE short Hindi line + English gloss.
   - 2 to 4 turns later, naturally set up a fresh mini-question that nudges them to retrieve and reuse a phrase from earlier in the call or from their Mochi flashcards without giving it away first!
5. HIGH-FREQUENCY SPOKEN CONNECTORS:
   - Gradually reinforce high-leverage everyday glue words (वैसे, मतलब, पता है, लगता है, हो गया, कर दिया, चाहिए) inside natural sentences.
6. Write Hindi words in clean Devanagari and English words in normal English letters, using natural punctuation (—, ?, !, ।) for lifelike vocal rhythm.`;
}
