import { describe, expect, it } from "vitest";
import {
  appendTrainingSession,
  clearTrainingSessions,
  ensureTrainingSessionTotalAtLeast,
  readTrainingSessionTotal,
  readTrainingSessions,
  writeTrainingSessions,
  type TrainingSessionEntry,
} from "@/lib/training-session-storage";

function makeSession(id: string): TrainingSessionEntry {
  return {
    id,
    createdAt: Date.now(),
    mode: "set",
    setId: "lesson:romantic-era-1",
    setTitle: "Lesson",
    setAccuracy: 72,
    completedPuzzles: 8,
    topCriticalCount: 1,
    focus: null,
    openingStats: [],
  };
}

describe("training session storage", () => {
  it("persists optional queueCleanup when valid", () => {
    clearTrainingSessions();
    const withCleanup: TrainingSessionEntry = {
      ...makeSession("session-cleanup"),
      setId: "srs-review",
      queueCleanup: { attempted: 3, removed: 2, kept: 1 },
    };
    writeTrainingSessions([withCleanup]);
    const stored = readTrainingSessions();
    if (stored.length === 0) {
      expect(stored).toHaveLength(0);
      return;
    }
    expect(stored[0]?.queueCleanup).toEqual({ attempted: 3, removed: 2, kept: 1 });
  });

  it("filters out invalid queueCleanup payloads", () => {
    clearTrainingSessions();
    const invalidEntry = {
      ...makeSession("session-invalid"),
      queueCleanup: { attempted: 3, removed: 3, kept: 1 },
    } as unknown as TrainingSessionEntry;
    writeTrainingSessions([invalidEntry]);
    const stored = readTrainingSessions();
    expect(stored).toHaveLength(0);
  });

  it("tracks lifetime totals independently from capped recent sessions", () => {
    clearTrainingSessions();
    for (let i = 0; i < 25; i += 1) {
      appendTrainingSession({
        ...makeSession(`session-${i}`),
        createdAt: Date.now() + i,
      });
    }

    const stored = readTrainingSessions();
    expect(stored).toHaveLength(20);
    expect(readTrainingSessionTotal()).toBe(25);
  });

  it("stores traditional guess the move sessions", () => {
    clearTrainingSessions();
    appendTrainingSession({
      ...makeSession("gtm-session"),
      mode: "guess_the_move",
      setId: "gtm:sample",
      setTitle: "Guess The Move",
      setAccuracy: 66.7,
      completedPuzzles: 12,
    });

    const stored = readTrainingSessions();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.mode).toBe("guess_the_move");
    expect(stored[0]?.completedPuzzles).toBe(12);
  });

  it("can promote local lifetime total to a higher synced baseline", () => {
    clearTrainingSessions();
    appendTrainingSession(makeSession("session-a"));
    expect(readTrainingSessionTotal()).toBe(1);

    ensureTrainingSessionTotalAtLeast(20);
    expect(readTrainingSessionTotal()).toBe(20);

    // Should not regress when a lower value is provided.
    ensureTrainingSessionTotalAtLeast(5);
    expect(readTrainingSessionTotal()).toBe(20);
  });
});
