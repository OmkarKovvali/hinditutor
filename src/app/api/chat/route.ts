import { NextRequest, NextResponse } from "next/server";
import { generateTutorTurn } from "@/lib/llm";
import { buildTutorSystemPrompt } from "@/lib/prompt";
import { SCENARIOS } from "@/lib/scenarios";
import { LevelId, LlmProvider, MistakeRecord } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      provider?: LlmProvider;
      level?: LevelId;
      scenarioId?: string;
      history?: { role: "user" | "assistant"; content: string }[];
      pastMistakes?: MistakeRecord[];
    };

    const provider: LlmProvider = body.provider || "sarvam";
    const level: LevelId = body.level || "bridge";
    const scenario =
      SCENARIOS.find((s) => s.id === body.scenarioId) || SCENARIOS[0];
    const history = Array.isArray(body.history) ? body.history.slice(-16) : [];
    const pastMistakes = Array.isArray(body.pastMistakes)
      ? body.pastMistakes
      : [];

    let apiKey = "";
    if (provider === "sarvam") {
      apiKey =
        req.headers.get("x-sarvam-key")?.trim() ||
        process.env.SARVAM_API_KEY ||
        "";
    } else if (provider === "gemini") {
      apiKey =
        req.headers.get("x-llm-key")?.trim() ||
        process.env.GEMINI_API_KEY ||
        "";
    } else if (provider === "openai") {
      apiKey =
        req.headers.get("x-llm-key")?.trim() ||
        process.env.OPENAI_API_KEY ||
        "";
    } else if (provider === "anthropic") {
      apiKey =
        req.headers.get("x-llm-key")?.trim() ||
        process.env.ANTHROPIC_API_KEY ||
        "";
    }

    if (!apiKey) {
      return NextResponse.json(
        {
          error: `Missing API key for ${provider}. Add it in .env.local or Settings.`,
        },
        { status: 401 }
      );
    }

    const systemPrompt = buildTutorSystemPrompt({
      scenario,
      level,
      pastMistakes,
    });

    const result = await generateTutorTurn({
      provider,
      apiKey,
      systemPrompt,
      history,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Chat request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
