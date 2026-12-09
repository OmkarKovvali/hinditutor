/**
 * Incremental clause splitter for low-latency LLM -> Bulbul WS TTS streaming.
 * Emits natural speakable chunks on Hindi/English punctuation or word thresholds
 * so TTS starts speaking within ~200ms instead of waiting for the full reply.
 */
export class ClauseChunker {
  private buffer = "";
  private emittedFirst = false;

  push(delta: string): string[] {
    this.buffer += delta;
    const chunks: string[] = [];

    while (true) {
      const next = this.extractClause();
      if (!next) break;
      const cleaned = sanitizeForSpeech(next);
      if (cleaned) {
        chunks.push(cleaned);
        this.emittedFirst = true;
      }
    }

    return chunks;
  }

  flush(): string | null {
    const cleaned = sanitizeForSpeech(this.buffer);
    this.buffer = "";
    return cleaned || null;
  }

  private extractClause(): string | null {
    // 1. For the very first chunk, split early on comma / dash if one appears early for minimal TTFA
    const minChars = this.emittedFirst ? 36 : 16;
    const pauseMatch = this.buffer.match(/^([\s\S]*?[,—–;:])\s+/);
    const sentenceMatch = this.buffer.match(/^([\s\S]*?[।?!.\n])(?:\s+|$)/);

    if (
      !this.emittedFirst &&
      pauseMatch &&
      pauseMatch[1].trim().length >= minChars &&
      (!sentenceMatch || pauseMatch[1].length < sentenceMatch[1].length)
    ) {
      const chunk = pauseMatch[1];
      this.buffer = this.buffer.slice(pauseMatch[0].length);
      return chunk;
    }

    // 2. Split on sentence-ending punctuation (Hindi danda, ?, !, ., newline)
    if (sentenceMatch && sentenceMatch[1].trim().length >= 4) {
      const chunk = sentenceMatch[1];
      this.buffer = this.buffer.slice(sentenceMatch[0].length);
      return chunk;
    }

    // 3. Subsequent long clauses can also split on comma / dash
    if (pauseMatch && pauseMatch[1].trim().length >= minChars) {
      const chunk = pauseMatch[1];
      this.buffer = this.buffer.slice(pauseMatch[0].length);
      return chunk;
    }

    // 4. Fallback word-count split if LLM writes a long run-on clause
    const words = this.buffer.trim().split(/\s+/);
    const wordCap = this.emittedFirst ? 14 : 8;
    if (words.length > wordCap) {
      const take = words.slice(0, wordCap).join(" ");
      const idx = this.buffer.indexOf(take);
      if (idx !== -1) {
        this.buffer = this.buffer.slice(idx + take.length).trimStart();
        return take;
      }
    }

    return null;
  }
}

export function sanitizeForSpeech(raw: string): string {
  return raw
    .replace(/[*_`~#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
