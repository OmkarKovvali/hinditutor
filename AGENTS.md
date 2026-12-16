# AGENTS.md — HindiTutor v2 (Agent-Native Voice Architecture)

> **Operating Standard (Omkar's Agent-Native Dev Playbook):**
> Treat this codebase as the agents' main input and automated checks as the supervisor. Every instant/cloud agent (Claude Code, OpenAI Codex, Antigravity) follows these rules without exception.

## 1. Core Invariant
**The web page is a stateless, ultra-fast voice mouthpiece. All tutoring memory, scenarios, level, mistakes, and pedagogy live in the agent (via MCP + `data/call-brief.json` + `data/learner-memory.json`).**

Do NOT add scenario pickers, phrasebook sidebars, chat history UIs, or `localStorage` tutoring state to `packages/web`.

## 2. Folder Architecture (Enforced by `npm run check:boundaries`)
- `packages/contracts/` — Pure TypeScript + Zod types (`CallBrief`, `TranscriptTurn`, `LearnerMemory`, `ClientToRelayEvent`, `RelayToClientEvent`). Zero internal imports.
- `packages/voice-relay/` — WebSocket voice relay (`:3001`): Sarvam `saaras:v4` STT → streaming LLM (`claude-haiku-5-5` / `sarvam-105b-conversations` / OpenAI / Gemini) → Sarvam `bulbul:v3` WS TTS + cross-session memory + bidirectional Mochi sync. May import ONLY `@hinditutor/contracts`.
- `packages/web/` — Single-screen minimal Voice Orb UI (`:3000`) + dev-only Testing Canvas (`/?canvas=1`). May import ONLY `@hinditutor/contracts`.
- `packages/mcp/` — Stdio MCP server (`get_latest_session`, `list_sessions`, `get_learner_memory`, `set_call_brief`, `get_call_brief`, `speak_hindi`, `listen_hindi`). May import ONLY `@hinditutor/contracts`.
- `data/` (gitignored) — Local state (`call-brief.json`, `learner-memory.json`, `sessions/*.jsonl`).

## 3. Agent-Native Engineering Loop (Mandatory for Every Task)
1. **Contracts first:** If data shapes change, update `packages/contracts` first. Never bypass Zod/TS types with `any`.
2. **Clean the garden:** Remove dead code or workarounds you touch — future agents copy whatever patterns exist here.
3. **Strict TDD (Red → Green):** Write a failing Vitest or Playwright test FIRST, then write the smallest clean change to make it pass. **Never weaken, skip, or delete an existing test** to force CI green.
4. **Mandatory Simplify Pass:** Before committing, re-read your diff and delete every unnecessary abstraction, wrapper, or helper. Simple, direct code beats clever indirection.
5. **Deterministic verification before PR:** `npm run verify && npm run test:e2e` MUST exit 0. Every PR must arrive with proof (passing checks, Playwright screenshots, and live Blaxel preview URL).
6. **Mistakes become checks:** Whenever a bug or repeated mistake is fixed, encode the prevention as a test, boundary check, or 1-line rule here — never rely on prose code comments.

## 4. Commands
- `npm run dev` — Start voice relay (`:3001`) + web orb (`:3000`).
- `npm run mcp` — Start stdio MCP server.
- `npm run verify` — **Required gate:** `check:boundaries` + strict `tsc --noEmit` + `vitest` + `web` build.
- `npm run test:e2e` — Playwright E2E (Voice Orb + Testing Canvas PCM fixture).

## 5. Rules Learned From Real APIs (Do Not Break)
- **Sarvam Chat:** use `sarvam-105b-conversations` (NOT `sarvam-m` [deprecated] or `sarvam-105b` [reasoning model]).
- **Anthropic Chat:** use `claude-haiku-5-5` with `thinking: { type: "disabled" }` and `max_tokens: 1500` (do NOT pass `temperature` — deprecated on Claude 5.5; leaving thinking enabled causes 4s+ lag and mid-sentence `max_tokens` cutoffs on long Hindi sentences).
- **Sarvam STT:** use `saaras:v4`, `language_code: "unknown"`, `mode: "codemix"`. Always normalize browser `audio/webm;codecs=opus` to 16kHz mono `audio/wav` via `toSarvamWav()`.
- **Sarvam TTS WS:** send `config` first with `output_audio_codec: "linear16"` and `speech_sample_rate: 24000` (NOT `mp3`), then `text` chunks, then `flush`.
- **Voice Relay env loading:** use `--env-file-if-exists=../../.env.local` so cloud/Blaxel sandboxes boot cleanly without a local `.env.local`.
- **Secrets:** read from `.env.local` or env vars; never hardcode, print, or commit keys.
