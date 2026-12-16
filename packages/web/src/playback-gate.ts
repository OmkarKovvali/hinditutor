/**
 * Deterministic client-side guard that eliminates audio overlap and state flicker
 * when interrupting Vaani mid-sentence to replay a Hindi phrase or pausing playback.
 */
export class PlaybackGate {
  private activeTurnId: string | null = null;
  private suppressedTurnIds = new Set<string>();
  private awaitingReplayTurnId: string | null = null;
  private activeReplayTurnId: string | null = null;

  reset(): void {
    this.activeTurnId = null;
    this.suppressedTurnIds.clear();
    this.awaitingReplayTurnId = null;
    this.activeReplayTurnId = null;
  }

  /** Called immediately when the user clicks Play or 0.75x on the phrase card. */
  beginReplay(replayTurnId: string): void {
    if (this.activeTurnId) {
      this.suppressedTurnIds.add(this.activeTurnId);
    }
    this.awaitingReplayTurnId = replayTurnId;
    this.activeReplayTurnId = replayTurnId;
  }

  /** Called when the user clicks Pause or interrupts Vaani by tapping the orb. */
  interruptActiveTurn(): void {
    if (this.activeTurnId) {
      this.suppressedTurnIds.add(this.activeTurnId);
    }
    if (this.awaitingReplayTurnId) {
      this.suppressedTurnIds.add(this.awaitingReplayTurnId);
    }
    if (this.activeReplayTurnId) {
      this.suppressedTurnIds.add(this.activeReplayTurnId);
    }
    this.awaitingReplayTurnId = null;
    this.activeReplayTurnId = null;
  }

  /** Called when the browser audio queue finishes draining all buffered PCM chunks. */
  markPlaybackFinished(): void {
    if (!this.awaitingReplayTurnId) {
      this.activeReplayTurnId = null;
    }
  }

  isAwaitingReplayAudio(): boolean {
    return this.awaitingReplayTurnId !== null;
  }

  isReplayInProgress(): boolean {
    return this.awaitingReplayTurnId !== null || this.activeReplayTurnId !== null;
  }

  shouldAcceptAudio(turnId: string): boolean {
    if (this.suppressedTurnIds.has(turnId)) return false;

    if (this.awaitingReplayTurnId) {
      if (turnId !== this.awaitingReplayTurnId) {
        // Stale chunk from an interrupted turn still in flight over the network
        return false;
      }
      this.awaitingReplayTurnId = null;
    }

    this.activeTurnId = turnId;
    return true;
  }

  shouldAcceptState(state: string): boolean {
    // Never let a stale or premature server "listening" event flicker the orb while a replay is pending/active
    if (state === "listening" && this.isReplayInProgress()) {
      return false;
    }
    return true;
  }
}
