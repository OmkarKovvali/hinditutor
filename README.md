# Vaani (वाणी) — Agent-Native Hindi Voice Tutor

An ultra-fast, native-sounding Hindi speaking practice setup built around one clean invariant:

> **The web page is a stateless voice mouthpiece (`<700 ms` streaming phone-call feel). All tutoring memory, scenarios, mistake tracking, and coaching live inside your AI agent via MCP.**

## Architecture

```
packages/contracts/    Pure Zod + TypeScript contracts (zero internal imports)
packages/voice-relay/  Local WS relay (:3001): Sarvam Saaras v4 -> Streaming LLM -> Sarvam Bulbul WS TTS + data/sessions/*.jsonl
packages/web/          Minimal single-screen Voice Orb UI (:3000): live VAD, instant barge-in, gapless audio queue
packages/mcp/          Stdio MCP server for Antigravity, Claude Desktop/Code, Cursor, & ChatGPT
skill/SKILL.md         Portable agent coaching skill
data/                  Shared local state (gitignored): call-brief.json + sessions/*.jsonl
```

## Quick Start

1. **Install & configure your Sarvam API key** (in `.env.local`, gitignored):
   ```bash
   npm install
   cp .env.example .env.local
   # Set SARVAM_API_KEY=...
   ```

2. **Run the verification harness:**
   ```bash
   npm run verify
   ```
   Checks architecture import boundaries (`scripts/check-boundaries.mjs`), strict TypeScript across all 4 workspaces, Vitest unit/integration tests, and the Vite production build.

3. **Start the live Voice Orb + Streaming Relay:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and press **Space** (or tap the orb).
   - Speak naturally in Hindi or Hinglish, or interrupt anytime in English (*"wait, how do I say I was stuck in traffic?"*).
   - Every turn logs live to `data/sessions/<id>.jsonl` so your agent can read it immediately when you hang up.

---

## Connect to Your Agent (MCP)

Add this MCP server entry to **Antigravity**, **Claude Desktop**, **Claude Code**, or **Cursor**:

```json
{
  "mcpServers": {
    "hinditutor": {
      "command": "npm",
      "args": ["run", "mcp", "--prefix", "/ABS/PATH/TO/hinditutor"],
      "env": {
        "HINDITUTOR_DATA_DIR": "/ABS/PATH/TO/hinditutor/data"
      }
    }
  }
}
```

### Exposed MCP Tools
* `get_latest_session` — Pulls the full transcript of the voice call you just finished.
* `list_sessions` — Lists recent Hindi practice calls.
* `set_call_brief` — Steers the voice orb's persona, level, focus mistakes, vocabulary, speaker, and pace (takes effect on the very next turn).
* `get_call_brief` — Inspects the active brief.
* `speak_hindi` — Speaks native Indian Hindi out of your Mac speakers via Sarvam Bulbul.
* `listen_hindi` — Records from your Mac mic and transcribes via Sarvam Saaras v4.
