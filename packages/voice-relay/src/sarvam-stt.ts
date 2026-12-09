import { spawn } from "node:child_process";

/**
 * Normalizes browser MediaRecorder blobs (e.g. `audio/webm;codecs=opus`, `audio/mp4`)
 * into 16kHz mono PCM WAV (`audio/wav`), which Sarvam STT accepts universally.
 */
export async function toSarvamWav(
  audioBuffer: Buffer,
  mimeType: string
): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
  const cleanMime = (mimeType || "").split(";")[0].trim().toLowerCase();
  if (
    cleanMime === "audio/wav" ||
    cleanMime === "audio/x-wav" ||
    cleanMime === "audio/wave"
  ) {
    return { buffer: audioBuffer, mimeType: "audio/wav", filename: "speech.wav" };
  }
  if (cleanMime === "audio/mpeg" || cleanMime === "audio/mp3") {
    return { buffer: audioBuffer, mimeType: "audio/mpeg", filename: "speech.mp3" };
  }

  const wavBuffer = await new Promise<Buffer>((resolve, reject) => {
    const ff = spawn("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      "pipe:0",
      "-ar",
      "16000",
      "-ac",
      "1",
      "-f",
      "wav",
      "pipe:1",
    ]);

    const out: Buffer[] = [];
    const err: Buffer[] = [];

    ff.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    ff.stderr.on("data", (chunk: Buffer) => err.push(chunk));
    ff.on("error", (e) => reject(new Error(`ffmpeg spawn failed: ${e.message}`)));
    ff.on("close", (code) => {
      if (code === 0 && out.length > 0) {
        resolve(Buffer.concat(out));
      } else {
        reject(
          new Error(
            `ffmpeg conversion failed (code ${code}): ${Buffer.concat(err)
              .toString("utf8")
              .slice(0, 200)}`
          )
        );
      }
    });

    ff.stdin.end(audioBuffer);
  });

  return { buffer: wavBuffer, mimeType: "audio/wav", filename: "speech.wav" };
}

export async function transcribeWithSarvam(params: {
  audioBuffer: Buffer;
  mimeType: string;
  apiKey: string;
}): Promise<string> {
  const { audioBuffer, mimeType, apiKey } = params;
  const normalized = await toSarvamWav(audioBuffer, mimeType);

  const fd = new FormData();
  fd.append(
    "file",
    new Blob([new Uint8Array(normalized.buffer)], { type: normalized.mimeType }),
    normalized.filename
  );
  fd.append("model", "saaras:v4");
  // "unknown" + "codemix" transcribes both Hindi/Hinglish AND pure English meta-questions cleanly!
  fd.append("language_code", "unknown");
  fd.append("mode", "codemix");

  const res = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
    },
    body: fd,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sarvam STT error (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = (await res.json()) as { transcript?: string };
  return data.transcript?.trim() || "";
}
