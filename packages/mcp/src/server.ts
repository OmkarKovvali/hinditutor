import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { listenHindiMac, speakHindiMac } from "./audio-io.js";
import {
  getCallBrief,
  getLatestSession,
  getLearnerMemory,
  listSessions,
  readSession,
  setCallBrief,
} from "./data-io.js";

const REMOTE_URL = (process.env.HINDITUTOR_REMOTE_URL || "").replace(/\/+$/, "");

async function remoteJson<T>(
  pathName: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${REMOTE_URL}${pathName}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Remote Vaani error (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

const server = new McpServer({
  name: "hinditutor",
  version: "2.0.0",
});

server.tool(
  "get_latest_session",
  "Get the transcript of the most recent (or specified) Hindi voice practice call so the agent immediately has full context of what was spoken.",
  {
    sessionId: z
      .string()
      .optional()
      .describe("Optional specific sessionId; defaults to most recent call."),
    maxTurns: z
      .number()
      .int()
      .min(1)
      .max(200)
      .optional()
      .describe("Maximum recent turns to return (default 40)."),
  },
  async ({ sessionId, maxTurns }) => {
    const limit = maxTurns ?? 40;
    if (REMOTE_URL) {
      const qs = new URLSearchParams({ maxTurns: String(limit) });
      if (sessionId) qs.set("sessionId", sessionId);
      const payload = await remoteJson<unknown>(`/api/sessions/latest?${qs}`);
      return {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      };
    }

    const session = sessionId
      ? readSession(sessionId)
      : getLatestSession();

    if (!session || session.turns.length === 0) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              found: false,
              message: "No Hindi voice practice sessions recorded yet.",
            }),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              found: true,
              sessionId: session.sessionId,
              briefTitle: session.briefTitle,
              startedAt: session.startedAt,
              totalTurns: session.turns.length,
              turns: session.turns.slice(-limit),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

server.tool(
  "list_sessions",
  "List recent Hindi voice practice sessions with timestamps and turn counts.",
  {
    limit: z.number().int().min(1).max(50).optional(),
  },
  async ({ limit }) => {
    if (REMOTE_URL) {
      const payload = await remoteJson<unknown>(
        `/api/sessions?limit=${limit ?? 10}`
      );
      return {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      };
    }
    const sessions = listSessions(limit ?? 10);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ sessions }, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "get_learner_memory",
  "Read the unified Vaani + Mochi LearnerMemory (last session summary, mastered/weak chunks, and latest Mochi flashcard review state).",
  {},
  async () => {
    const memory = REMOTE_URL
      ? await remoteJson<unknown>("/api/memory")
      : getLearnerMemory();
    return {
      content: [{ type: "text", text: JSON.stringify(memory, null, 2) }],
    };
  }
);

server.tool(
  "get_call_brief",
  "Read the current CallBrief that steers the Vaani voice call mouthpiece.",
  {},
  async () => {
    const brief = REMOTE_URL
      ? await remoteJson<unknown>("/api/brief")
      : getCallBrief();
    return {
      content: [{ type: "text", text: JSON.stringify(brief, null, 2) }],
    };
  }
);

server.tool(
  "set_call_brief",
  "Steer the Vaani live Hindi voice call by updating data/call-brief.json (scenario title, level, persona, mistakes to drill, vocabulary, voice speaker, pace). Takes effect immediately on the next voice turn.",
  {
    title: z.string().optional(),
    level: z.enum(["beginner", "bridge", "intermediate", "advanced"]).optional(),
    persona: z.string().optional(),
    focusMistakes: z.array(z.string()).optional(),
    vocabulary: z.array(z.string()).optional(),
    extraInstructions: z.string().optional(),
    speaker: z
      .string()
      .optional()
      .describe("Sarvam bulbul:v3 speaker, e.g. priya, shubh, rohan, ritu, kabir"),
    pace: z.number().min(0.5).max(1.5).optional(),
    llmProvider: z.enum(["sarvam", "gemini", "openai", "anthropic"]).optional(),
  },
  async (patch) => {
    const cleanPatch = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined)
    );
    const result = REMOTE_URL
      ? await remoteJson<unknown>("/api/brief", {
          method: "PUT",
          body: JSON.stringify(cleanPatch),
        })
      : { updated: setCallBrief(cleanPatch) };
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "speak_hindi",
  "Speak natural native Indian Hindi out loud through the Mac speakers using Sarvam Bulbul TTS.",
  {
    text: z.string().min(1).describe("Hindi or Hinglish text to speak aloud"),
    speaker: z.string().optional().describe("Sarvam speaker (default priya)"),
    pace: z.number().min(0.5).max(1.5).optional(),
  },
  async ({ text, speaker, pace }) => {
    const apiKey = process.env.SARVAM_API_KEY || "";
    if (!apiKey) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "SARVAM_API_KEY is missing. Set it in .env.local or MCP env.",
          },
        ],
      };
    }

    const result = await speakHindiMac({ text, speaker, pace, apiKey });
    return {
      content: [
        {
          type: "text",
          text: `Spoke Hindi (${result.speaker}, ${result.bytes} bytes).`,
        },
      ],
    };
  }
);

server.tool(
  "listen_hindi",
  "Record from the Mac microphone and transcribe Hindi/Hinglish/English using Sarvam Saaras v4.",
  {
    maxSeconds: z
      .number()
      .int()
      .min(2)
      .max(25)
      .optional()
      .describe("Recording duration in seconds (default 7)"),
  },
  async ({ maxSeconds }) => {
    const apiKey = process.env.SARVAM_API_KEY || "";
    if (!apiKey) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "SARVAM_API_KEY is missing. Set it in .env.local or MCP env.",
          },
        ],
      };
    }

    const transcript = await listenHindiMac({ maxSeconds, apiKey });
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ transcript }),
        },
      ],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[hinditutor-mcp] fatal:", err);
  process.exit(1);
});
