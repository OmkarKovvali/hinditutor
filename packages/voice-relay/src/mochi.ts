import { execFileSync } from "node:child_process";
import {
  FlashcardDraft,
  MochiReviewSnapshot,
} from "@hinditutor/contracts";

const MOCHI_BASE = "https://app.mochi.cards/api/";

export function resolveMochiApiKey(): string | null {
  const envKey = process.env.MOCHI_API_KEY?.trim();
  if (envKey) return envKey;
  if (process.platform === "darwin") {
    try {
      const out = execFileSync(
        "security",
        ["find-generic-password", "-s", "mochi-api", "-a", "local-learning", "-w"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
      ).trim();
      if (out) return out;
    } catch {
      return null;
    }
  }
  return null;
}

export function formatMochiCardContent(card: FlashcardDraft): string {
  const lines = [
    card.front.trim(),
    "",
    "---",
    "",
    `# ${card.devanagari.trim()}`,
    `**${card.hinglish.trim()}**`,
  ];
  if (card.note.trim()) {
    lines.push("", card.note.trim());
  }
  return lines.join("\n");
}

interface RawMochiCard {
  id: string;
  content?: string;
  tags?: string[];
  "trashed?"?: unknown;
  reviews?: {
    date?: { date?: string } | string;
    "remembered?"?: boolean;
  }[];
}

export function parseMochiCardSnapshot(raw: RawMochiCard): MochiReviewSnapshot {
  const content = raw.content || "";
  const [frontRaw = "", backRaw = ""] = content.split(/\n---\n/);
  const front = frontRaw.replace(/^#+\s*/gm, "").trim();
  const backSummary = backRaw
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(" · ");

  const reviews = Array.isArray(raw.reviews) ? raw.reviews : [];
  const latest = reviews[reviews.length - 1];
  const lastDate =
    typeof latest?.date === "string" ? latest.date : latest?.date?.date;

  return {
    cardId: raw.id,
    front,
    backSummary,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    reviewCount: reviews.length,
    lastRemembered:
      typeof latest?.["remembered?"] === "boolean"
        ? latest["remembered?"]
        : undefined,
    lastReviewedAt: lastDate,
  };
}

async function mochiRequest<T>(
  apiKey: string,
  method: "GET" | "POST",
  apiPath: string,
  body?: unknown
): Promise<T> {
  const auth = Buffer.from(`${apiKey}:`).toString("base64");
  const res = await fetch(`${MOCHI_BASE}${apiPath}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Mochi API ${method} ${apiPath} failed (${res.status})`);
  }
  return (await res.json()) as T;
}

async function mochiListAll<T>(apiKey: string, apiPath: string): Promise<T[]> {
  const docs: T[] = [];
  let bookmark: string | undefined;
  const seen = new Set<string>();
  const sep = apiPath.includes("?") ? "&" : "?";

  while (true) {
    const qs = bookmark
      ? `${sep}limit=100&bookmark=${encodeURIComponent(bookmark)}`
      : `${sep}limit=100`;
    const page = await mochiRequest<{ docs?: T[]; bookmark?: string }>(
      apiKey,
      "GET",
      `${apiPath}${qs}`
    );
    const items = page.docs || [];
    docs.push(...items);
    if (!page.bookmark || seen.has(page.bookmark) || items.length === 0) break;
    seen.add(page.bookmark);
    bookmark = page.bookmark;
  }
  return docs;
}

export async function ensureMochiDeck(
  deckName = "Vaani · Spoken Hindi",
  apiKey = resolveMochiApiKey()
): Promise<{ deckId: string; deckName: string } | null> {
  if (!apiKey) return null;
  const decks = await mochiListAll<{
    id: string;
    name?: string;
    "trashed?"?: unknown;
  }>(apiKey, "decks");

  const existing = decks.find(
    (d) => d.name === deckName && !d["trashed?"]
  );
  if (existing) return { deckId: existing.id, deckName };

  const created = await mochiRequest<{ id: string }>(apiKey, "POST", "decks", {
    name: deckName,
  });
  return { deckId: created.id, deckName };
}

export async function pullMochiDeckSnapshot(
  deckName = "Vaani · Spoken Hindi",
  apiKey = resolveMochiApiKey()
): Promise<{ deckId: string; cards: MochiReviewSnapshot[] } | null> {
  if (!apiKey) return null;
  const deck = await ensureMochiDeck(deckName, apiKey);
  if (!deck) return null;

  const rawCards = await mochiListAll<RawMochiCard>(
    apiKey,
    `cards?deck-id=${encodeURIComponent(deck.deckId)}`
  );
  const active = rawCards
    .filter((c) => !c["trashed?"])
    .map(parseMochiCardSnapshot);

  return { deckId: deck.deckId, cards: active };
}

export async function pushCardsToMochi(
  cards: FlashcardDraft[],
  deckName = "Vaani · Spoken Hindi",
  apiKey = resolveMochiApiKey()
): Promise<{ deckId: string; created: number; skipped: number } | null> {
  if (!apiKey || cards.length === 0) return null;
  const deck = await ensureMochiDeck(deckName, apiKey);
  if (!deck) return null;

  const rawExisting = await mochiListAll<RawMochiCard>(
    apiKey,
    `cards?deck-id=${encodeURIComponent(deck.deckId)}`
  );
  const existingFronts = new Set(
    rawExisting
      .filter((c) => !c["trashed?"])
      .map((c) => parseMochiCardSnapshot(c).front.toLowerCase())
  );

  let created = 0;
  let skipped = 0;

  for (const card of cards) {
    const key = card.front.trim().toLowerCase();
    if (existingFronts.has(key)) {
      skipped++;
      continue;
    }
    const content = formatMochiCardContent(card);
    await mochiRequest(apiKey, "POST", "cards", {
      "deck-id": deck.deckId,
      content,
      "manual-tags": [card.category],
    });
    existingFronts.add(key);
    created++;
  }

  return { deckId: deck.deckId, created, skipped };
}
