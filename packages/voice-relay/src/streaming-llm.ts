import { LlmProvider } from "@hinditutor/contracts";

export interface LlmMessage {
  role: "user" | "assistant";
  content: string;
}

function resolveLlmKey(provider: LlmProvider): string {
  if (provider === "gemini") return process.env.GEMINI_API_KEY || "";
  if (provider === "openai") return process.env.OPENAI_API_KEY || "";
  if (provider === "anthropic") return process.env.ANTHROPIC_API_KEY || "";
  return process.env.SARVAM_API_KEY || "";
}

async function* readSseDataLines(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        yield payload;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function* streamTutorReply(params: {
  provider: LlmProvider;
  systemPrompt: string;
  history: LlmMessage[];
  signal: AbortSignal;
}): AsyncGenerator<string> {
  const { provider, systemPrompt, history, signal } = params;
  const apiKey = resolveLlmKey(provider);

  if (!apiKey) {
    throw new Error(
      `Missing API key for provider "${provider}". Check .env.local.`
    );
  }

  if (provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse&key=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: history.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        generationConfig: { temperature: 0.7, maxOutputTokens: 900 },
      }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Gemini stream error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }

    for await (const payload of readSseDataLines(res.body, signal)) {
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (delta) yield delta;
      } catch {
        // ignore partial JSON
      }
    }
    return;
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      signal,
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 1500,
        thinking: { type: "disabled" },
        stream: true,
        system: systemPrompt,
        messages: history,
      }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Anthropic stream error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }

    for await (const payload of readSseDataLines(res.body, signal)) {
      try {
        const parsed = JSON.parse(payload);
        if (parsed?.type === "content_block_delta" && parsed?.delta?.text) {
          yield parsed.delta.text;
        }
      } catch {
        // ignore
      }
    }
    return;
  }

  // OpenAI-compatible SSE streaming: Sarvam (`sarvam-105b-conversations`) or OpenAI (`gpt-4o-mini`)
  const isOpenAi = provider === "openai";
  const endpoint = isOpenAi
    ? "https://api.openai.com/v1/chat/completions"
    : "https://api.sarvam.ai/v1/chat/completions";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(isOpenAi
      ? { Authorization: `Bearer ${apiKey}` }
      : { "api-subscription-key": apiKey }),
  };

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      model: isOpenAi ? "gpt-4o-mini" : "sarvam-105b-conversations",
      temperature: 0.65,
      max_tokens: 900,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt },
        ...history,
      ],
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`${provider} stream error (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }

  for await (const payload of readSseDataLines(res.body, signal)) {
    try {
      const parsed = JSON.parse(payload);
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    } catch {
      // ignore
    }
  }
}
