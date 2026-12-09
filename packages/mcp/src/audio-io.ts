import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function speakHindiMac(params: {
  text: string;
  speaker?: string;
  pace?: number;
  model?: "bulbul:v3" | "bulbul:v4-flash";
  apiKey: string;
}): Promise<{ bytes: number; speaker: string }> {
  const speaker = params.speaker || "priya";
  const model = params.model || "bulbul:v3";
  const pace = Math.min(2.0, Math.max(0.5, params.pace ?? 0.95));

  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": params.apiKey,
    },
    body: JSON.stringify({
      text: params.text.slice(0, 2400),
      target_language_code: "hi-IN",
      model,
      speaker,
      pace,
    }),
  });

  if (!res.ok) {
    throw new Error(`Sarvam TTS error (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }

  const data = (await res.json()) as { audios?: string[] };
  const audioBase64 = data.audios?.[0];
  if (!audioBase64) throw new Error("Sarvam TTS returned empty audio.");

  const wavBuf = Buffer.from(audioBase64, "base64");
  const tmpFile = path.join(os.tmpdir(), `vaani-speak-${Date.now()}.wav`);
  fs.writeFileSync(tmpFile, wavBuf);

  try {
    await execFileAsync("afplay", [tmpFile]);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }

  return { bytes: wavBuf.length, speaker };
}

export async function listenHindiMac(params: {
  maxSeconds?: number;
  apiKey: string;
}): Promise<string> {
  const seconds = Math.min(25, Math.max(2, params.maxSeconds ?? 7));
  const tmpFile = path.join(os.tmpdir(), `vaani-listen-${Date.now()}.wav`);

  try {
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "avfoundation",
      "-i",
      ":0",
      "-t",
      String(seconds),
      "-ar",
      "16000",
      "-ac",
      "1",
      tmpFile,
    ]);

    const wavBuf = fs.readFileSync(tmpFile);
    const fd = new FormData();
    fd.append(
      "file",
      new Blob([new Uint8Array(wavBuf)], { type: "audio/wav" }),
      "mic.wav"
    );
    fd.append("model", "saaras:v4");
    fd.append("language_code", "unknown");
    fd.append("mode", "codemix");

    const res = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: {
        "api-subscription-key": params.apiKey,
      },
      body: fd,
    });

    if (!res.ok) {
      throw new Error(`Sarvam STT error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }

    const data = (await res.json()) as { transcript?: string };
    return data.transcript?.trim() || "";
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}
