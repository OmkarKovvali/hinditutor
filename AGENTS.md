# AGENTS.md — HindiTutor v2 (Agent-Native Voice Architecture)

## Core Invariant
**The web page is a stateless, ultra-fast voice mouthpiece. All tutoring memory, scenarios, level, mistakes, and pedagogy live in the agent (via MCP + `data/call-brief.json`).**

Do NOT add scenario pickers, phrasebook sidebars, chat history UIs, or `localStorage` tutoring state to `packages/web`.

## Folder Architecture (Enforced by `npm run check:boundaries`)
- `packages/contracts/` — Pure TypeScript + Zod types (`CallBrief`, `TranscriptTurn`, `ClientToRelayEvent`, `RelayToClientEvent`). Zero internal imports.
- `packages/voice-relay/` — Local WebSocket voice relay (`:3001`): Sarvam `saaras:v4` STT → streaming LLM (`sarvam-105b-conversations` / Gemini / OpenAI / Anthropic) → Sarvam `bulbul:v3` WebSocket TTS (`wss://api.sarvam.ai/text-to-speech/ws`) + barge-in + `data/sessions/*.jsonl` logger. May import ONLY `@hinditutor/contracts`.
- `packages/web/` — Single-screen minimal Voice Orb UI (`:3000`): live mic VAD, instant barge-in, gapless audio playback, optional single-line live caption. May import ONLY `@hinditutor/contracts`.
- `packages/mcp/` — Stdio MCP server exposing `get_latest_session`, `list_sessions`, `set_call_brief`, `get_call_brief`, `speak_hindi`, `listen_hindi` to Antigravity, Claude, Cursor, and ChatGPT. May import ONLY `@hinditutor/contracts`.
- `data/` (gitignored) — Shared local state (`call-brief.json`, `sessions/<id>.jsonl`).

## Commands
- `npm run dev` — Start streaming voice relay (`:3001`) + minimal web orb (`:3000`).
- `npm run mcp` — Start stdio MCP server.
- `npm run verify` — **Required gate before any commit:** import boundaries + strict `tsc --noEmit` + `vitest` + `web` build.
- `npm run test:e2e` — Playwright E2E (Voice Orb + Testing Canvas PCM fixture).

## Test-Driven Development (TDD — Mandatory)
1. For every new feature or bug fix, **write a failing Vitest or Playwright test FIRST** (Red).
2. Implement the smallest clean change until `npm run verify && npm run test:e2e` pass (Green).
3. **Never weaken, skip, or delete an existing test** to force CI green. If a contract intentionally changes, explain why in the PR.

## Rules Learned From Real APIs (Do Not Break)
- Sarvam Chat: use `sarvam-105b-conversations` (NOT `sarvam-m` [deprecated] and NOT `sarvam-105b` [reasoning model that exhausts tokens]).
- Anthropic Chat: use `claude-haiku-5-5` (do NOT pass `temperature` — deprecated on Claude 5.5 models).
- Sarvam STT: use `saaras:v4` with `language_code: "unknown"` and `mode: "codemix"` so English meta-questions ("how do I say X?") and Hindi/Hinglish both transcribe cleanly. Always normalize browser `audio/webm;codecs=opus` to 16kHz mono `audio/wav` via `toSarvamWav()` before uploading (Sarvam STT rejects `audio/webm; codecs=opus`).
- Sarvam TTS WS: send `config` first with `output_audio_codec: "linear16"` and `speech_sample_rate: 24000` (NOT `mp3`, because Bulbul WS splits MP3 mid-frame and breaks per-chunk `new Audio()`), then `text` chunks, then `flush`. Always unlock Web `AudioContext` on user gesture and support clean barge-in abort + REST fallback.
- Secrets: read `SARVAM_API_KEY` from `.env.local`; never hardcode, print, or commit keys.
