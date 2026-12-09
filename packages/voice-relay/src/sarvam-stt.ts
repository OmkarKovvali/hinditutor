export async function transcribeWithSarvam(params: {
  audioBuffer: Buffer;
  mimeType: string;
  apiKey: string;
}): Promise<string> {
  const { audioBuffer, mimeType, apiKey } = params;
  const ext = mimeType.includes("wav")
    ? "wav"
    : mimeType.includes("mp4")
    ? "mp4"
    : mimeType.includes("ogg")
    ? "ogg"
    : "webm";

  const fd = new FormData();
  fd.append(
    "file",
    new Blob([new Uint8Array(audioBuffer)], { type: mimeType || "audio/webm" }),
    `speech.${ext}`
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
