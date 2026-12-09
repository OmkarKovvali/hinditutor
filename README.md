# Vaani (वाणी) — Native Hindi Speaking Tutor

A personal, voice-first Hindi speaking coach built on **Sarvam AI** so your practice partner actually sounds like a native Indian Hindi speaker—not a westernized AI voice.

## Why This Exists
General-purpose voice AIs often have an anglicized cadence in Hindi, miss Hinglish code-switching, and don't track your recurring mistakes. **Vaani** pairs:
- **Sarvam `saaras:v4`** (STT) — accurately transcribes natural Hindi, broken Hindi, and Hinglish code-mixing.
- **Sarvam `bulbul:v3` / `bulbul:v4-flash`** (TTS) — genuinely native Indian Hindi voices with adjustable learner pace (`0.70×` – `1.20×`) and one-tap **Slow Replay (`0.76×`)**.
- **Sarvam `sarvam-105b-conversations`** (default, works with **just one Sarvam key!**) — or optionally **Gemini 2.5 Flash**, **OpenAI GPT-4o Mini**, or **Claude Sonnet** — prompted to speak short, natural everyday Hindi so *you* do 70% of the talking.

## Features
- **Push-to-Talk (Spacebar / Mic)** & **Hands-Free Auto-Stop** silence detection
- **Ear-First Immersion Mode** — blurs teacher text until you tap to peek, training real listening
- **Devanagari + Romanized Hinglish + toggleable English meaning** on every reply
- **Inline Native Tips** — catches gender, postposition, and phrasing mistakes with a **"Hear & Repeat"** button
- **Corrections Log & Phrasebook** — persisted locally in your browser with instant replay & slow-replay
- **6 Real-Life Scenarios** — Chai & Catch-up, Ordering Food, Calling Family, Auto & Directions, Work Small Talk, and **My Mistakes Drill**

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Add your Sarvam API key** in `.env.local` (copy from `.env.example`):
   ```bash
   cp .env.example .env.local
   # Set SARVAM_API_KEY=...
   ```
   *(Optional: add `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` if you want to switch the conversation brain in Settings.)*

3. **Run locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and press **Spacebar** (or tap the mic) to start speaking Hindi!
