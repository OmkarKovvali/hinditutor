# Tickets — HindiTutor v2

| ID | Scope | Owned Path | Verification Gate | Status |
| :--- | :--- | :--- | :--- | :--- |
| **T00** | Clean v1, `AGENTS.md`, `contracts`, import-boundary linter, `npm run verify` | `AGENTS.md`, `packages/contracts/`, `scripts/` | `npm run check:boundaries && npm run typecheck` | `done` |
| **T01** | Streaming Voice Relay (Saaras STT + Streaming LLM + Bulbul WS + `.jsonl` session store) | `packages/voice-relay/` | `vitest` (5/5 passed) + live Bulbul WS E2E (15 MP3 chunks streamed) | `done` |
| **T02** | Minimal single-screen Voice Orb UI (live VAD, instant barge-in, gapless audio queue) | `packages/web/` | `vite build` (667ms) + browser screenshot proof | `done` |
| **T03** | Stdio MCP Server (`get_latest_session`, `list_sessions`, `set_call_brief`, `get_call_brief`, `speak_hindi`, `listen_hindi`) + Skill | `packages/mcp/`, `skill/` | `vitest` (2/2 passed) + skill installed | `done` |
| **T04** | Simplify pass + full `npm run verify` + visual artifact update + push | Repo-wide | `npm run verify` green + pushed to `main` | `done` |
