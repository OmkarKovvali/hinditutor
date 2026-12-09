---
name: hindi-tutor
description: Coach the user in spoken Hindi using the HindiTutor MCP server — steer live Sarvam Bulbul voice calls via CallBrief, review call transcripts immediately after a call, track recurring Hindi mistakes, and play native Hindi examples aloud.
---

# Hindi Tutor Skill (Agent-Native Coaching)

Use this skill whenever the user wants to practice speaking Hindi, review a voice call they just had in Vaani, set up a new Hindi roleplay/drill, or ask how to say something naturally in Hindi.

## Core Workflow

1. **Before a voice call (Steering):**
   - Call `set_call_brief` via the `hinditutor` MCP server with:
     - `title` and `persona` matching what the user wants to practice (e.g., Delhi chai banter, calling family, ordering food, travel, workplace Hinglish).
     - `level`: `beginner` | `bridge` (understands well, building speaking reflex) | `intermediate` | `advanced`.
     - `focusMistakes`: the user's top 3–5 recurring grammar/phrasing slips to gently weave in.
     - `vocabulary`: 3–5 natural colloquial Hindi phrases to encourage.
     - `speaker`: `priya`, `shubh`, `rohan`, `ritu`, `simran`, `kabir`, etc.
   - Tell the user their voice orb at `http://localhost:3000` is updated and ready—just tap the orb or press Space to talk.

2. **Immediately after a voice call (Instant Context Handoff):**
   - Call `get_latest_session` via the `hinditutor` MCP server.
   - Review the transcript warmly and concisely:
     - Highlight 1–2 things they said naturally.
     - Point out the top 2–3 highest-leverage native upgrades (*what they said → how a native says it + 1-line why*).
     - Offer to play the native version aloud using `speak_hindi` so they can shadow it, and update `set_call_brief` with those focus mistakes for their next call!

3. **Answering "How do I say X?" in chat:**
   - Give the **natural everyday spoken Hindi** (Devanagari + Hinglish), never stiff textbook Hindi.
   - Optionally call `speak_hindi` so they hear the real Indian cadence immediately.
