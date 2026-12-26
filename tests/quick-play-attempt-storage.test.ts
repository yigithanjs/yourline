import { beforeEach, describe, expect, it } from "vitest";
import {
  clearLessonAttemptSnapshot,
  hydrateLessonAttemptState,
  readLessonAttemptSnapshot,
  writeLessonAttemptSnapshot,
} from "@/lib/quick-play-attempt-storage";
import { parsePositionRow, type PositionRow } from "@/lib/position-row";

function makePosition(id: string): PositionRow {
  return {
    id,
    fen: "8/8/8/8/8/8/8/K6k w - - 0 1",
    position_context: "Test context",
    starting_eval: 0,
    year: 1858,
    event: "Friendly",
    difficulty: 1200,
    tags: ["endgame"],
    opponent_name: "Anderssen",
    master_name: "Morphy",
    master_title: null,
    player_color: "white",
    phase: "endgame",
    result: "1-0",
    opening_eco: null,
    opening_name: null,
    master_line: [{ move_num: 1, san: "Ka2", uci: "a1a2", annotation: null }],
    full_game_pgn: null,
    conclusion: null,
  };
}

describe("quick play attempt storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("round-trips lesson attempt snapshots through local storage", () => {
    writeLessonAttemptSnapshot({
      lessonId: "lesson-1",
      attemptId: "attempt-1",
      positions: [makePosition("pos-1")],
      savedAt: 123,
    });

    expect(readLessonAttemptSnapshot("lesson-1")).toEqual({
      lessonId: "lesson-1",
      attemptId: "attempt-1",
      positions: [makePosition("pos-1")],
      savedAt: 123,
    });
  });

  it("clears stored lesson attempts explicitly", () => {
    writeLessonAttemptSnapshot({
      lessonId: "lesson-2",
      attemptId: "attempt-2",
      positions: [makePosition("pos-2")],
      savedAt: 456,
    });

    clearLessonAttemptSnapshot("lesson-2");

    expect(readLessonAttemptSnapshot("lesson-2")).toBeNull();
  });

  it("reuses a stored lesson attempt before creating a fresh one", () => {
    writeLessonAttemptSnapshot({
      lessonId: "lesson-3",
      attemptId: "attempt-3",
      positions: [makePosition("stored-pos")],
      savedAt: 789,
    });

    const hydrated = hydrateLessonAttemptState({
      lessonId: "lesson-3",
      incomingPositions: [makePosition("incoming-pos")],
      resetCurrentAttempt: false,
    });

    expect(hydrated.source).toBe("storage");
    expect(hydrated.positions).toEqual([makePosition("stored-pos")]);
  });

  it("replaces the attempt snapshot when a reset is requested", () => {
    writeLessonAttemptSnapshot({
      lessonId: "lesson-4",
      attemptId: "attempt-4",
      positions: [makePosition("old-pos")],
      savedAt: 111,
    });

    const hydrated = hydrateLessonAttemptState({
      lessonId: "lesson-4",
      incomingPositions: [makePosition("new-pos")],
      resetCurrentAttempt: true,
    });

    expect(hydrated.source).toBe("reset");
    expect(hydrated.positions).toEqual([makePosition("new-pos")]);
    expect(readLessonAttemptSnapshot("lesson-4")?.positions).toEqual([makePosition("new-pos")]);
  });
});

describe("position row parsing", () => {
  it("normalizes valid serialized rows", () => {
    expect(
      parsePositionRow({
        ...makePosition("pos-3"),
        tags: ["endgame", 42, "morphy"],
      }),
    ).toEqual({
      ...makePosition("pos-3"),
      tags: ["endgame", "morphy"],
    });
  });

  it("rejects malformed serialized rows", () => {
    expect(
      parsePositionRow({
        ...makePosition("pos-4"),
        phase: "unknown",
      }),
    ).toBeNull();
  });
});

it("restores only versioned scores belonging to their original lesson slots", () => {
  const score = { positionId: "a", puzzleIndex: 1, scoreVersion: 2 as const,
    tier: "acceptable" as const, startCp: 0, endCp: 0, gapVsMasterCp: null, puzzleAccuracy: 90 };
  writeLessonAttemptSnapshot({
    lessonId: "restore", attemptId: "one", positions: [makePosition("a"), makePosition("b")],
    savedAt: 123, scores: [score, { ...score, puzzleIndex: 2 }, { ...score, puzzleAccuracy: 150 }],
  });
  expect(readLessonAttemptSnapshot("restore")?.scores).toEqual([score]);
});
