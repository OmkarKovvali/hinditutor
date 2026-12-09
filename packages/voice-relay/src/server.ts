import http from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import {
  CallBrief,
  ClientToRelayEventSchema,
  RelayToClientEvent,
  VOICE_RELAY_PORT,
} from "@hinditutor/contracts";
import { ClauseChunker } from "./clause-chunker.js";
import { buildVoiceSystemPrompt } from "./prompt.js";
import { transcribeWithSarvam } from "./sarvam-stt.js";
import { BulbulWsSession } from "./sarvam-tts-ws.js";
import {
  appendSessionTurn,
  loadCallBrief,
  readSessionTurns,
} from "./session-store.js";
import { LlmMessage, streamTutorReply } from "./streaming-llm.js";

function sendEvent(ws: WebSocket, evt: RelayToClientEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(evt));
  }
}

function makeSessionId(): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return `call-${stamp}-${Math.random().toString(36).slice(2, 6)}`;
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.url === "/health") {
    const brief = loadCallBrief();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        ok: true,
        sarvamConfigured: Boolean(process.env.SARVAM_API_KEY),
        briefTitle: brief.title,
        speaker: brief.speaker,
      })
    );
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  let sessionId = makeSessionId();
  let brief: CallBrief = loadCallBrief();
  let history: LlmMessage[] = [];
  let activeAbort: AbortController | null = null;
  let activeTts: BulbulWsSession | null = null;

  const cancelInFlight = () => {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    if (activeTts) {
      activeTts.abort();
      activeTts = null;
    }
  };

  const runAssistantTurn = async (userText: string, turnStartMs: number) => {
    cancelInFlight();

    const sarvamKey = process.env.SARVAM_API_KEY || "";
    if (!sarvamKey) {
      sendEvent(ws, {
        type: "error",
        message: "SARVAM_API_KEY is not set in .env.local",
      });
      sendEvent(ws, { type: "state", state: "idle" });
      return;
    }

    // Reload latest agent brief on every turn so mid-call agent updates take effect immediately!
    brief = loadCallBrief();

    const userTurnId = `u-${Date.now()}`;
    history.push({ role: "user", content: userText });
    appendSessionTurn(
      {
        id: userTurnId,
        sessionId,
        role: "user",
        text: userText,
        timestamp: new Date().toISOString(),
      },
      brief.title
    );
    sendEvent(ws, { type: "user_transcript", turnId: userTurnId, text: userText });

    const assistantTurnId = `a-${Date.now()}`;
    const abort = new AbortController();
    activeAbort = abort;

    let chunkIndex = 0;
    let firstAudioLatencyMs: number | undefined;
    let fullText = "";

    const tts = new BulbulWsSession({
      apiKey: sarvamKey,
      model: brief.ttsModel,
      speaker: brief.speaker,
      pace: brief.pace,
      onAudioChunk: (audioBase64, mimeType) => {
        if (abort.signal.aborted) return;
        if (firstAudioLatencyMs === undefined) {
          firstAudioLatencyMs = Date.now() - turnStartMs;
          sendEvent(ws, { type: "state", state: "speaking" });
        }
        sendEvent(ws, {
          type: "audio_chunk",
          turnId: assistantTurnId,
          chunkIndex: chunkIndex++,
          audioBase64,
          mimeType,
          firstAudioLatencyMs: chunkIndex === 1 ? firstAudioLatencyMs : undefined,
        });
      },
      onError: (err) => {
        if (!abort.signal.aborted) {
          sendEvent(ws, { type: "error", message: err.message });
        }
      },
    });
    activeTts = tts;

    sendEvent(ws, { type: "state", state: "thinking" });

    try {
      const chunker = new ClauseChunker();
      const systemPrompt = buildVoiceSystemPrompt(brief);

      for await (const delta of streamTutorReply({
        provider: brief.llmProvider,
        systemPrompt,
        history: history.slice(-16),
        signal: abort.signal,
      })) {
        if (abort.signal.aborted) break;
        fullText += delta;
        sendEvent(ws, {
          type: "assistant_text_delta",
          turnId: assistantTurnId,
          delta,
          fullText,
        });

        const clauses = chunker.push(delta);
        for (const clause of clauses) {
          await tts.sendText(clause);
        }
      }

      if (!abort.signal.aborted) {
        const tail = chunker.flush();
        if (tail) await tts.sendText(tail);
        await tts.flushAndWait();

        const cleanFinal = fullText.trim();
        if (cleanFinal) {
          history.push({ role: "assistant", content: cleanFinal });
          appendSessionTurn(
            {
              id: assistantTurnId,
              sessionId,
              role: "assistant",
              text: cleanFinal,
              timestamp: new Date().toISOString(),
              latencyMs: firstAudioLatencyMs,
            },
            brief.title
          );
        }

        sendEvent(ws, {
          type: "turn_complete",
          turnId: assistantTurnId,
          fullText: cleanFinal,
          firstAudioLatencyMs,
        });
        sendEvent(ws, { type: "state", state: "listening" });
      }
    } catch (err) {
      if (!abort.signal.aborted) {
        sendEvent(ws, {
          type: "error",
          message: err instanceof Error ? err.message : "Voice turn failed",
        });
        sendEvent(ws, { type: "state", state: "listening" });
      }
    } finally {
      if (activeAbort === abort) activeAbort = null;
      if (activeTts === tts) activeTts = null;
    }
  };

  ws.on("message", async (raw) => {
    try {
      const parsed = ClientToRelayEventSchema.parse(JSON.parse(raw.toString()));

      if (parsed.type === "start_call") {
        cancelInFlight();
        brief = loadCallBrief();
        sessionId = parsed.sessionId || makeSessionId();
        const existing = readSessionTurns(sessionId);
        history = existing.turns.map((t) => ({ role: t.role, content: t.text }));

        sendEvent(ws, { type: "call_ready", sessionId, brief });
        sendEvent(ws, { type: "state", state: "listening" });
        return;
      }

      if (parsed.type === "barge_in") {
        cancelInFlight();
        sendEvent(ws, { type: "barge_in_ack" });
        sendEvent(ws, { type: "state", state: "listening" });
        return;
      }

      if (parsed.type === "end_call") {
        cancelInFlight();
        sendEvent(ws, { type: "state", state: "idle" });
        return;
      }

      if (parsed.type === "user_text") {
        await runAssistantTurn(parsed.text.trim(), Date.now());
        return;
      }

      if (parsed.type === "user_audio") {
        const turnStartMs = Date.now();
        cancelInFlight();
        sendEvent(ws, { type: "state", state: "transcribing" });

        const sarvamKey = process.env.SARVAM_API_KEY || "";
        if (!sarvamKey) {
          sendEvent(ws, {
            type: "error",
            message: "SARVAM_API_KEY is not set in .env.local",
          });
          sendEvent(ws, { type: "state", state: "listening" });
          return;
        }

        const audioBuffer = Buffer.from(parsed.audioBase64, "base64");
        const transcript = await transcribeWithSarvam({
          audioBuffer,
          mimeType: parsed.mimeType,
          apiKey: sarvamKey,
        });

        if (!transcript) {
          sendEvent(ws, { type: "state", state: "listening" });
          return;
        }

        await runAssistantTurn(transcript, turnStartMs);
      }
    } catch (err) {
      sendEvent(ws, {
        type: "error",
        message: err instanceof Error ? err.message : "Invalid message",
      });
    }
  });

  ws.on("close", () => {
    cancelInFlight();
  });
});

const PORT = Number(process.env.VOICE_RELAY_PORT) || VOICE_RELAY_PORT;
server.listen(PORT, () => {
  console.log(`[voice-relay] listening on ws://localhost:${PORT}`);
});
