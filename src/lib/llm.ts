import { LlmProvider, TutorTurnResponse } from "./types";

interface SimpleMsg {
  role: "user" | "assistant";
  content: string;
}

function extractJson(raw: string): TutorTurnResponse {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  const jsonStr =
    firstBrace !== -1 && lastBrace !== -1
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;

  const parsed = JSON.parse(jsonStr) as Partial<TutorTurnResponse>;

  return {
    replyDevanagari: parsed.replyDevanagari?.trim() || "अच्छा, और बताओ—आगे क्या हुआ?",
    replyHinglish: parsed.replyHinglish?.trim() || "Achha, aur batao—aage kya hua?",
    replyEnglish: parsed.replyEnglish?.trim() || "Nice, tell me more—what happened next?",
    correction:
      parsed.correction &&
      parsed.correction.nativeWayDevanagari &&
      parsed.correction.why
        ? {
            whatYouSaid: parsed.correction.whatYouSaid || "",
            nativeWayDevanagari: parsed.correction.nativeWayDevanagari,
            nativeWayHinglish: parsed.correction.nativeWayHinglish || "",
            why: parsed.correction.why,
          }
        : null,
    suggestedReplies: Array.isArray(parsed.suggestedReplies)
      ? parsed.suggestedReplies.slice(0, 3)
      : [],
    vocabHighlights: Array.isArray(parsed.vocabHighlights)
      ? parsed.vocabHighlights.slice(0, 3)
      : [],
  };
}

export async function generateTutorTurn(params: {
  provider: LlmProvider;
  apiKey: string;
  systemPrompt: string;
  history: SimpleMsg[];
}): Promise<TutorTurnResponse> {
  const { provider, apiKey, systemPrompt, history } = params;

  if (provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const contents = history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.7,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${err.slice(0, 240)}`);
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Gemini returned an empty response.");
    return extractJson(text);
  }

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.7,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          ...history.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`OpenAI API error (${res.status}): ${err.slice(0, 240)}`);
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error("OpenAI returned an empty response.");
    return extractJson(text);
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 900,
        temperature: 0.7,
        system: systemPrompt,
        messages: history.map((m) => ({ role: m.role, content: m.content })),
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Anthropic API error (${res.status}): ${err.slice(0, 240)}`);
    }

    const data = await res.json();
    const text = data?.content?.[0]?.text;
    if (!text) throw new Error("Anthropic returned an empty response.");
    return extractJson(text);
  }

  // Default: Sarvam-105B-Conversations (fast, non-reasoning, works with just SARVAM_API_KEY!)
  const res = await fetch("https://api.sarvam.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": apiKey,
    },
    body: JSON.stringify({
      model: "sarvam-105b-conversations",
      temperature: 0.65,
      max_tokens: 1200,
      messages: [
        { role: "system", content: systemPrompt },
        ...history.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Sarvam Chat API error (${res.status}): ${err.slice(0, 240)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("Sarvam Chat returned an empty response.");
  return extractJson(text);
}
