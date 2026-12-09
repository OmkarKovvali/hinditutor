import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    sarvam: Boolean(process.env.SARVAM_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
  });
}
