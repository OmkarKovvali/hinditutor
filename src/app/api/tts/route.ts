import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const apiKey =
      req.headers.get("x-sarvam-key")?.trim() || process.env.SARVAM_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing Sarvam API key. Add SARVAM_API_KEY in .env.local or Settings." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      text?: string;
      speaker?: string;
      model?: string;
      pace?: number;
      target_language_code?: string;
    };

    const text = body.text?.trim();
    if (!text) {
      return NextResponse.json({ error: "Text is required." }, { status: 400 });
    }

    const model = body.model === "bulbul:v4-flash" ? "bulbul:v4-flash" : "bulbul:v3";
    const speaker =
      body.speaker?.trim() || (model === "bulbul:v4-flash" ? "shubh_enhi_ads" : "priya");
    const pace = Math.min(2.0, Math.max(0.5, Number(body.pace) || 0.95));
    const target_language_code = body.target_language_code || "hi-IN";

    const sarvamRes = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        target_language_code,
        model,
        speaker,
        pace,
      }),
    });

    if (!sarvamRes.ok) {
      const errText = await sarvamRes.text();
      return NextResponse.json(
        { error: `Sarvam TTS error (${sarvamRes.status}): ${errText.slice(0, 300)}` },
        { status: sarvamRes.status }
      );
    }

    const data = (await sarvamRes.json()) as { audios?: string[] };
    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      return NextResponse.json(
        { error: "Sarvam TTS returned no audio." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      audioBase64,
      mimeType: "audio/wav",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "TTS request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
