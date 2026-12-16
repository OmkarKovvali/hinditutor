import { TargetHindiPhrase } from "@hinditutor/contracts";

const INDEPENDENT_VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo",
  ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au",
};

const MATRAS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo",
  "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ng",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "ny",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
  क़: "q", ख़: "kh", ग़: "gh", ज़: "z", ड़: "d", ढ़: "dh", फ़: "f",
};

const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

const NUKTA = "\u093C";
const HALANT = "\u094D";

function isConsonantChar(ch: string): boolean {
  return ch in CONSONANTS;
}

/**
 * Lightweight phonetic Devanagari -> Romanized Hinglish transliterator
 * for the optional hidden-by-default "Aa" hint toggle.
 */
export function devanagariToHinglish(input: string): string {
  const words = input.split(/(\s+)/);
  return words
    .map((token) => {
      if (!/[\u0900-\u097F]/.test(token)) return token;

      const chars = Array.from(token);
      let out = "";
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const next = chars[i + 1];

        if (ch in DEVANAGARI_DIGITS) {
          out += DEVANAGARI_DIGITS[ch];
          continue;
        }
        if (ch === "।") {
          out += ".";
          continue;
        }
        if (ch in INDEPENDENT_VOWELS) {
          out += INDEPENDENT_VOWELS[ch];
          continue;
        }

        // Handle consonant + optional nukta
        let base = ch;
        let step = i;
        if (next === NUKTA && `${ch}${NUKTA}` in CONSONANTS) {
          base = `${ch}${NUKTA}`;
          step = i + 1;
        }

        if (base in CONSONANTS) {
          out += CONSONANTS[base];
          const after = chars[step + 1];
          const after2 = chars[step + 2];

          if (after === HALANT) {
            i = step + 1;
            continue;
          }
          if (after && after in MATRAS) {
            out += MATRAS[after];
            i = step + 1;
            continue;
          }
          if (after === "ं" || after === "ँ") {
            const atWordEnd = !after2 || !isConsonantChar(after2);
            out += atWordEnd ? "an" : "an";
            i = step + 1;
            continue;
          }

          // Schwa deletion: drop inherent 'a' at word end (unless single consonant)
          const hasFollowingLetter = Boolean(
            after &&
              (isConsonantChar(after) ||
                after in INDEPENDENT_VOWELS ||
                after === "ं" ||
                after === "ँ")
          );
          if (hasFollowingLetter) {
            out += "a";
          }
          i = step;
          continue;
        }

        if (ch === "ं" || ch === "ँ") {
          out += "n";
          continue;
        }
        if (ch === "ः") {
          out += "h";
          continue;
        }
        out += ch;
      }
      return out;
    })
    .join("")
    .replace(/\s+([?.!,])/g, "$1")
    .trim();
}

/**
 * Deterministically extracts up to 2 complete Hindi target sentences/chunks from
 * Vaani's reply (Devanagari spans + embedded digits) with zero LLM latency.
 */
export function extractTargetHindiPhrases(replyText: string): TargetHindiPhrase[] {
  // Match continuous Hindi spans containing Devanagari words (allowing digits, spaces, commas, ?, !)
  const spanRegex =
    /[\u0900-\u097F][\u0900-\u097F0-9\s,'"–—-]*[\u0900-\u097F][।?!]?/g;
  const rawMatches = replyText.match(spanRegex) || [];

  const cleaned = rawMatches
    .map((m) =>
      m
        .replace(/^[\s,'"–—-]+/, "")
        .replace(/[\s,'"–—-]+$/, "")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter((m) => {
      const words = m.split(/\s+/).filter(Boolean);
      const devanagariCount = (m.match(/[\u0900-\u097F]/g) || []).length;
      // Require at least 2 words and 6 Devanagari chars so single grammar particles like "हूँ" are excluded
      return words.length >= 2 && devanagariCount >= 6;
    });

  // Deduplicate and drop shorter substrings that are already contained in a longer sentence
  const unique: string[] = [];
  for (const candidate of cleaned) {
    const norm = candidate.replace(/[।?!.]+$/, "");
    if (unique.some((u) => u.replace(/[।?!.]+$/, "") === norm)) continue;
    unique.push(candidate);
  }

  const nonSubstrings = unique.filter((cand) => {
    const norm = cand.replace(/[।?!.]+$/, "");
    return !unique.some((other) => {
      const otherNorm = other.replace(/[।?!.]+$/, "");
      return otherNorm.length > norm.length && otherNorm.includes(norm);
    });
  });

  // Rank longest/most complete phrases first (preserving appearance order among top 2)
  const topSet = new Set(
    [...nonSubstrings]
      .sort((a, b) => b.length - a.length)
      .slice(0, 2)
  );
  const ordered = nonSubstrings.filter((p) => topSet.has(p)).slice(0, 2);

  return ordered.map((devanagari) => ({
    devanagari,
    hinglish: devanagariToHinglish(devanagari),
  }));
}
