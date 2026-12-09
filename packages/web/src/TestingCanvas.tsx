import { useCallback, useRef, useState } from "react";
import { App, VoiceSocketLike } from "./App";
import { MockVoiceSocket } from "./mock-relay";

interface WireEntry {
  id: number;
  dir: "in" | "out";
  type: string;
  preview: string;
  at: string;
}

/**
 * Dev / PR-Preview Interactive Testing Canvas (`/?canvas=1`).
 * Puts the real Vaani Voice Orb app at the center of a lightweight workbench with
 * zero-API-key Mock Relay mode, VAD pause control, 1-click scenario injectors,
 * and a live WebSocket wire event inspector.
 */
export function TestingCanvas() {
  const [useMockRelay, setUseMockRelay] = useState(true);
  const [vadPauseMs, setVadPauseMs] = useState(1500);
  const [events, setEvents] = useState<WireEntry[]>([]);
  const injectRef = useRef<((text: string) => void) | null>(null);
  const seqRef = useRef(0);

  const logEvent = useCallback((dir: "in" | "out", evt: unknown) => {
    const obj = evt as { type?: string; text?: string; fullText?: string; state?: string; message?: string };
    const preview =
      obj.text || obj.fullText || obj.state || obj.message || "";
    setEvents((prev) =>
      [
        {
          id: ++seqRef.current,
          dir,
          type: obj.type || "unknown",
          preview: preview.slice(0, 64),
          at: new Date().toLocaleTimeString(),
        },
        ...prev,
      ].slice(0, 12)
    );
  }, []);

  const socketFactory = useCallback(
    (url: string): VoiceSocketLike => {
      if (useMockRelay) {
        return new MockVoiceSocket(logEvent);
      }
      return new WebSocket(url);
    },
    [logEvent, useMockRelay]
  );

  return (
    <div className="min-h-screen bg-[#EFEAE2] p-4 text-[#1C1917] sm:p-6">
      <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[260px_1fr_280px]">
        {/* Left Control Rail */}
        <aside className="flex flex-col gap-4 rounded-2xl border border-[#DFD6C7] bg-white p-4 shadow-xs">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#D95D39]">
              Testing Canvas
            </p>
            <p className="mt-0.5 text-xs text-[#78716C]">
              Drive the real app in the center with zero API keys or live relay.
            </p>
          </div>

          {/* Relay Mode Toggle */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Backend Mode
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F5EFE6] p-1 text-xs">
              <button
                type="button"
                onClick={() => setUseMockRelay(true)}
                className={`rounded-lg py-1.5 font-semibold transition ${
                  useMockRelay
                    ? "bg-[#1C1917] text-white"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                Mock (Offline)
              </button>
              <button
                type="button"
                onClick={() => setUseMockRelay(false)}
                className={`rounded-lg py-1.5 font-semibold transition ${
                  !useMockRelay
                    ? "bg-[#1C1917] text-white"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                Live Relay
              </button>
            </div>
          </div>

          {/* Feature Flag: VAD Pause */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#57534E]">
              <span className="uppercase tracking-wider">VAD Pause</span>
              <span>{vadPauseMs} ms</span>
            </div>
            <input
              type="range"
              min={800}
              max={2400}
              step={100}
              value={vadPauseMs}
              onChange={(e) => setVadPauseMs(Number(e.target.value))}
              className="w-full accent-[#D95D39]"
            />
          </div>

          {/* 1-Click Scenario Injectors */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Inject Turn (Start Call First)
            </p>
            <button
              type="button"
              onClick={() =>
                injectRef.current?.("How do I say I was stuck in traffic?")
              }
              className="w-full rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-2 text-left text-xs font-medium hover:border-[#D95D39]"
            >
              🇬🇧 Ask in English (“stuck in traffic”)
            </button>
            <button
              type="button"
              onClick={() => injectRef.current?.("मैंने आज सुबह चाय पी।")}
              className="w-full rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-2 text-left text-xs font-medium hover:border-[#D95D39]"
            >
              🇮🇳 Speak Hindi (“मैंने आज सुबह चाय पी”)
            </button>
            <button
              type="button"
              onClick={() => injectRef.current?.("__TRIGGER_ERROR__")}
              className="w-full rounded-xl border border-[#F2C6B6] bg-[#FFF3EE] px-3 py-2 text-left text-xs font-medium text-[#9A3412] hover:border-[#D95D39]"
            >
              ⚠️ Simulate Error State
            </button>
          </div>

          <a
            href="/"
            className="mt-auto text-center text-xs font-medium text-[#78716C] underline hover:text-[#1C1917]"
          >
            Exit Canvas → Pure Voice Orb
          </a>
        </aside>

        {/* Center App Frame */}
        <section className="min-h-[600px]">
          <App
            key={useMockRelay ? "mock" : "live"}
            embedded
            disableMic={useMockRelay}
            vadPauseMs={vadPauseMs}
            socketFactory={socketFactory}
            externalInjectRef={injectRef}
          />
        </section>

        {/* Right Wire Inspector */}
        <aside className="flex flex-col rounded-2xl border border-[#DFD6C7] bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Wire Events
            </p>
            <button
              type="button"
              onClick={() => setEvents([])}
              className="text-[11px] text-[#78716C] hover:text-[#1C1917]"
            >
              Clear
            </button>
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto font-mono text-[11px]">
            {events.length === 0 ? (
              <p className="text-[#A8A29E]">
                Tap the orb to start a mock call and inspect WebSocket events
                live.
              </p>
            ) : (
              events.map((e) => (
                <div
                  key={e.id}
                  className="rounded-lg border border-[#EFE8DC] bg-[#FAF7F2] px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-bold ${
                        e.dir === "out" ? "text-[#D95D39]" : "text-[#2D6A4F]"
                      }`}
                    >
                      {e.dir === "out" ? "→" : "←"} {e.type}
                    </span>
                    <span className="text-[10px] text-[#A8A29E]">{e.at}</span>
                  </div>
                  {e.preview && (
                    <p className="mt-0.5 truncate text-[#57534E]">
                      {e.preview}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
