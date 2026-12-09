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

    const incoming = await req.formData();
    const file = incoming.get("file");
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ error: "Audio file is required." }, { status: 400 });
    }

    const languageCode = (incoming.get("language_code") as string) || "hi-IN";
    const mode = (incoming.get("mode") as string) || "codemix";

    const outbound = new FormData();
    outbound.append("file", file, "recording.webm");
    outbound.append("model", "saaras:v4");
    outbound.append("language_code", languageCode);
    outbound.append("mode", mode);

    const sarvamRes = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: outbound,
    });

    if (!sarvamRes.ok) {
      const errText = await sarvamRes.text();
      return NextResponse.json(
        { error: `Sarvam STT error (${sarvamRes.status}): ${errText.slice(0, 300)}` },
        { status: sarvamRes.status }
      );
    }

    const data = (await sarvamRes.json()) as {
      transcript?: string;
      language_code?: string;
    };

    return NextResponse.json({
      transcript: data.transcript?.trim() || "",
      languageCode: data.language_code || languageCode,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "STT request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
