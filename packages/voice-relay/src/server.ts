import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import {
  CallBrief,
  ClientToRelayEventSchema,
  RelayToClientEvent,
  VOICE_RELAY_PORT,
} from "@hinditutor/contracts";
import { ClauseChunker } from "./clause-chunker.js";
import { resolveSessionMode } from "./access-mode.js";
import { extractTargetHindiPhrases } from "./hindi-phrases.js";
import { loadLearnerMemory } from "./memory-store.js";
import {
  PhraseAudioCache,
  synthesizeSarvamPhraseWav,
} from "./phrase-audio-cache.js";
import { buildVoiceSystemPrompt } from "./prompt.js";
import { transcribeWithSarvam } from "./sarvam-stt.js";
import { BulbulWsSession } from "./sarvam-tts-ws.js";
import {
  distillSessionToMemoryAndMochi,
  syncMochiIntoLearnerMemory,
} from "./session-distiller.js";
import {
  appendSessionTurn,
  listSessions,
  loadCallBrief,
  readSessionTurns,
  saveCallBrief,
} from "./session-store.js";
import { LlmMessage, streamTutorReply } from "./streaming-llm.js";

const WEB_DIST_DIR = path.resolve(process.cwd(), "../web/dist");

const MIME_BY_EXT: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
};

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown
): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendEvent(ws: WebSocket, evt: RelayToClientEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(evt));
  }
}

function makeSessionId(): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return `call-${stamp}-${Math.random().toString(36).slice(2, 6)}`;
}

const phraseAudioCache = new PhraseAudioCache((text, speaker) => {
  const apiKey = process.env.SARVAM_API_KEY || "";
  if (!apiKey) {
    return Promise.reject(new Error("SARVAM_API_KEY is not set"));
  }
  const brief = loadCallBrief();
  return synthesizeSarvamPhraseWav(text, speaker, brief.ttsModel, apiKey);
}, 100);

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const { isGuest: isGuestHttp } = resolveSessionMode(req);

  if (url.pathname === "/health") {
    const brief = loadCallBrief();
    sendJson(res, 200, {
      ok: true,
      sarvamConfigured: Boolean(process.env.SARVAM_API_KEY),
      briefTitle: brief.title,
      speaker: brief.speaker,
      llmProvider: brief.llmProvider,
    });
    return;
  }

  if (url.pathname === "/api/brief") {
    if (req.method === "GET") {
      sendJson(res, 200, loadCallBrief());
      return;
    }
    if (req.method === "PUT") {
      if (isGuestHttp) {
        sendJson(res, 403, { error: "Owner access required" });
        return;
      }
      try {
        const patch = (await readJsonBody(req)) as Partial<CallBrief>;
        const updated = saveCallBrief(patch);
        sendJson(res, 200, { updated });
      } catch (err) {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : "Invalid brief payload",
        });
      }
      return;
    }
  }

  if (url.pathname === "/api/phrase-audio" && req.method === "POST") {
    try {
      const body = (await readJsonBody(req)) as { text?: string; speaker?: string };
      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (!text) {
        sendJson(res, 400, { error: "Missing text" });
        return;
      }
      const speaker =
        (typeof body.speaker === "string" && body.speaker.trim()) ||
        loadCallBrief().speaker;
      const wav = await phraseAudioCache.getOrCreate(text, speaker);
      res.writeHead(200, {
        "Content-Type": "audio/wav",
        "Content-Length": String(wav.length),
        "Cache-Control": "private, max-age=3600",
      });
      res.end(wav);
    } catch (err) {
      sendJson(res, 502, {
        error: err instanceof Error ? err.message : "Failed to synthesize phrase audio",
      });
    }
    return;
  }

  if (url.pathname === "/api/memory" && req.method === "GET") {
    if (isGuestHttp) {
      sendJson(res, 403, { error: "Owner access required" });
      return;
    }
    sendJson(res, 200, loadLearnerMemory());
    return;
  }

  if (url.pathname === "/api/sessions" && req.method === "GET") {
    if (isGuestHttp) {
      sendJson(res, 403, { error: "Owner access required" });
      return;
    }
    const limit = Number(url.searchParams.get("limit")) || 10;
    sendJson(res, 200, { sessions: listSessions(limit) });
    return;
  }

  if (url.pathname === "/api/sessions/latest" && req.method === "GET") {
    if (isGuestHttp) {
      sendJson(res, 403, { error: "Owner access required" });
      return;
    }
    const sessionId = url.searchParams.get("sessionId");
    const maxTurns = Number(url.searchParams.get("maxTurns")) || 40;
    const targetId = sessionId || listSessions(1)[0]?.sessionId;
    if (!targetId) {
      sendJson(res, 200, {
        found: false,
        message: "No Hindi voice practice sessions recorded yet.",
      });
      return;
    }
    const detail = readSessionTurns(targetId);
    sendJson(res, 200, {
      found: detail.turns.length > 0,
      sessionId: targetId,
      briefTitle: detail.briefTitle,
      startedAt: detail.startedAt,
      totalTurns: detail.turns.length,
      turns: detail.turns.slice(-maxTurns),
    });
    return;
  }

  // Serve built single-screen Voice Orb static assets on the same port (for EC2 + Tailscale)
  if (req.method === "GET" && fs.existsSync(WEB_DIST_DIR)) {
    const requested = url.pathname === "/" ? "/index.html" : url.pathname;
    const safePath = path.normalize(requested).replace(/^(\.\.(\/|\\|$))+/, "");
    let filePath = path.join(WEB_DIST_DIR, safePath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(WEB_DIST_DIR, "index.html");
    }
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath);
      res.writeHead(200, {
        "Content-Type": MIME_BY_EXT[ext] || "application/octet-stream",
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
  }

  res.writeHead(404);
  res.end("Not found");
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws, req) => {
  const { isGuest, userLogin } = resolveSessionMode(req);
  if (isGuest) {
    console.log(
      `[voice-relay] guest session connected (${userLogin || "guest-flag"}) — memory & Mochi disabled`
    );
  }
  let sessionId = makeSessionId();
  let brief: CallBrief = loadCallBrief();
  let history: LlmMessage[] = [];
  let previousTurns: { role: "user" | "assistant"; text: string }[] = [];
  let distilledThisSession = false;
  let activeAbort: AbortController | null = null;
  let activeTts: BulbulWsSession | null = null;

  const triggerDistillOnce = () => {
    if (isGuest || distilledThisSession || history.length < 2) return;
    distilledThisSession = true;
    const { turns } = readSessionTurns(sessionId);
    if (turns.length >= 2) {
      void distillSessionToMemoryAndMochi(sessionId, turns)
        .then((res) => {
          if (res) {
            console.log(
              `[voice-relay] distilled ${sessionId} -> Mochi (+${res.mochiCreated} cards, ${res.mochiSkipped} skipped)`
            );
          }
        })
        .catch((err) => {
          console.error(`[voice-relay] distill failed for ${sessionId}:`, err);
        });
    }
  };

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

  const runAssistantTurn = async (
    userText: string,
    turnStartMs: number,
    sttMs?: number
  ) => {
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
    if (!isGuest) {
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
    }
    sendEvent(ws, { type: "user_transcript", turnId: userTurnId, text: userText });

    const assistantTurnId = `a-${Date.now()}`;
    const abort = new AbortController();
    activeAbort = abort;

    const llmStartMs = Date.now();
    let llmFirstTokenMs: number | undefined;
    let firstClauseSentAtMs: number | undefined;
    let ttsFirstAudioMs: number | undefined;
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
          const now = Date.now();
          firstAudioLatencyMs = now - turnStartMs;
          if (firstClauseSentAtMs !== undefined) {
            ttsFirstAudioMs = now - firstClauseSentAtMs;
          }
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
      const systemPrompt = isGuest
        ? buildVoiceSystemPrompt(brief)
        : buildVoiceSystemPrompt(brief, {
            memory: loadLearnerMemory(),
            previousTurns,
          });

      for await (const delta of streamTutorReply({
        provider: brief.llmProvider,
        systemPrompt,
        history: history.slice(-60),
        signal: abort.signal,
      })) {
        if (abort.signal.aborted) break;
        if (llmFirstTokenMs === undefined) {
          llmFirstTokenMs = Date.now() - llmStartMs;
        }
        fullText += delta;
        sendEvent(ws, {
          type: "assistant_text_delta",
          turnId: assistantTurnId,
          delta,
          fullText,
        });

        const clauses = chunker.push(delta);
        for (const clause of clauses) {
          if (firstClauseSentAtMs === undefined) firstClauseSentAtMs = Date.now();
          await tts.sendText(clause);
        }
      }

      if (!abort.signal.aborted) {
        const tail = chunker.flush();
        if (tail) {
          if (firstClauseSentAtMs === undefined) firstClauseSentAtMs = Date.now();
          await tts.sendText(tail);
        }
        await tts.flushAndWait();

        const cleanFinal = fullText.trim();
        if (cleanFinal) {
          history.push({ role: "assistant", content: cleanFinal });
          if (!isGuest) {
            appendSessionTurn(
              {
                id: assistantTurnId,
                sessionId,
                role: "assistant",
                text: cleanFinal,
                timestamp: new Date().toISOString(),
                latencyMs: firstAudioLatencyMs,
                timings: {
                  sttMs,
                  llmFirstTokenMs,
                  ttsFirstAudioMs,
                  totalFirstAudioMs: firstAudioLatencyMs,
                },
              },
              brief.title
            );
          }
        }

        sendEvent(ws, {
          type: "turn_complete",
          turnId: assistantTurnId,
          fullText: cleanFinal,
          firstAudioLatencyMs,
          targetPhrases: extractTargetHindiPhrases(cleanFinal),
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
        distilledThisSession = false;
        sessionId = parsed.sessionId || makeSessionId();
        if (isGuest) {
          history = [];
          previousTurns = [];
        } else {
          const existing = readSessionTurns(sessionId);
          history = existing.turns.map((t) => ({ role: t.role, content: t.text }));

          // Load recent turns across the last 3 non-empty prior sessions (up to 12 turns total)
          // so quick 1-turn test calls never wipe out context from an earlier full practice call.
          const priorSessions = listSessions(6).filter(
            (s) => s.sessionId !== sessionId && s.turnCount > 0
          );
          const collected: { role: "user" | "assistant"; text: string }[] = [];
          for (const s of priorSessions.slice(0, 3).reverse()) {
            const turns = readSessionTurns(s.sessionId).turns.slice(-6);
            for (const t of turns) {
              collected.push({ role: t.role, text: t.text });
            }
          }
          previousTurns = collected.slice(-12);

          // Catch-up distill if the latest substantial session wasn't distilled yet (e.g. abrupt disconnect or server restart)
          const currentMem = loadLearnerMemory();
          const latestSubstantial = priorSessions.find((s) => s.turnCount >= 4);
          if (
            latestSubstantial &&
            latestSubstantial.sessionId !== currentMem.lastSessionId
          ) {
            const { turns } = readSessionTurns(latestSubstantial.sessionId);
            void distillSessionToMemoryAndMochi(
              latestSubstantial.sessionId,
              turns
            )
              .then((res) => {
                if (res) {
                  console.log(
                    `[voice-relay] catch-up distilled ${latestSubstantial.sessionId} -> Mochi (+${res.mochiCreated} cards, ${res.mochiSkipped} skipped)`
                  );
                }
              })
              .catch((err) => {
                console.error("[voice-relay] catch-up distill failed:", err);
              });
          }

          // Pull latest Mochi flashcard reviews in the background (Mochi -> Vaani)
          void syncMochiIntoLearnerMemory().catch(() => {});
        }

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
        triggerDistillOnce();
        sendEvent(ws, { type: "state", state: "idle" });
        return;
      }

      if (parsed.type === "user_text") {
        await runAssistantTurn(parsed.text.trim(), Date.now());
        return;
      }

      if (parsed.type === "replay_phrase") {
        cancelInFlight();
        const sarvamKey = process.env.SARVAM_API_KEY || "";
        if (!sarvamKey) {
          sendEvent(ws, { type: "error", message: "SARVAM_API_KEY is not set" });
          return;
        }
        const phrase = parsed.text.trim();
        if (!phrase) return;

        const replayTurnId = parsed.turnId || `r-${Date.now()}`;
        const replayStartMs = Date.now();
        let chunkIndex = 0;
        let firstAudioLatencyMs: number | undefined;
        const abort = new AbortController();
        activeAbort = abort;

        sendEvent(ws, { type: "state", state: "speaking" });

        const tts = new BulbulWsSession({
          apiKey: sarvamKey,
          model: brief.ttsModel,
          speaker: brief.speaker,
          pace: parsed.pace ?? brief.pace,
          onAudioChunk: (audioBase64, mimeType) => {
            if (abort.signal.aborted) return;
            if (firstAudioLatencyMs === undefined) {
              firstAudioLatencyMs = Date.now() - replayStartMs;
            }
            sendEvent(ws, {
              type: "audio_chunk",
              turnId: replayTurnId,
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

        try {
          await tts.sendText(phrase);
          await tts.flushAndWait();
        } finally {
          if (activeAbort === abort) activeAbort = null;
          if (activeTts === tts) activeTts = null;
          if (!abort.signal.aborted) {
            sendEvent(ws, { type: "state", state: "listening" });
          }
        }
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
        const sttStart = Date.now();
        const transcript = await transcribeWithSarvam({
          audioBuffer,
          mimeType: parsed.mimeType,
          apiKey: sarvamKey,
        });
        const sttMs = Date.now() - sttStart;

        if (!transcript) {
          sendEvent(ws, { type: "state", state: "listening" });
          return;
        }

        await runAssistantTurn(transcript, turnStartMs, sttMs);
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
    triggerDistillOnce();
  });
});

const PORT = Number(process.env.VOICE_RELAY_PORT) || VOICE_RELAY_PORT;
server.listen(PORT, () => {
  console.log(`[voice-relay] listening on ws://localhost:${PORT}`);
});
