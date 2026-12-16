import { describe, expect, it } from "vitest";
import { PlaybackGate } from "./playback-gate";

describe("PlaybackGate (stale audio & replay state-transition guard)", () => {
  it("drops stale in-flight audio chunks from an interrupted Vaani turn when user hits Play mid-sentence", () => {
    const gate = new PlaybackGate();

    // Vaani is speaking turn a-1
    expect(gate.shouldAcceptAudio("a-1")).toBe(true);
    expect(gate.shouldAcceptState("listening")).toBe(true);

    // User interrupts Vaani mid-sentence by hitting Play -> expects r-2
    gate.beginReplay("r-2");

    // Stale in-flight chunks & state changes from a-1 MUST be dropped
    expect(gate.shouldAcceptAudio("a-1")).toBe(false);
    expect(gate.shouldAcceptState("listening")).toBe(false);

    // Replay chunks from r-2 ARE accepted and complete the handoff
    expect(gate.shouldAcceptAudio("r-2")).toBe(true);
    expect(gate.isAwaitingReplayAudio()).toBe(false);
  });

  it("drops remaining replay chunks cleanly when user hits Pause mid-replay", () => {
    const gate = new PlaybackGate();
    gate.beginReplay("r-2");
    expect(gate.shouldAcceptAudio("r-2")).toBe(true);

    // User hits Pause
    gate.interruptActiveTurn();
    expect(gate.shouldAcceptAudio("r-2")).toBe(false);

    // Next normal assistant turn a-3 works cleanly
    expect(gate.shouldAcceptAudio("a-3")).toBe(true);
  });

  it("ignores premature server 'listening' state while replay audio is still queued or pending", () => {
    const gate = new PlaybackGate();
    gate.beginReplay("r-5");
    expect(gate.shouldAcceptState("listening")).toBe(false);

    // First chunk arrives -> still playing locally, so server 'listening' shouldn't flicker UI until audio drains
    expect(gate.shouldAcceptAudio("r-5")).toBe(true);
    gate.markPlaybackFinished();
    expect(gate.shouldAcceptState("listening")).toBe(true);
  });
});
