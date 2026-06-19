import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearLessonContinuitySnapshots,
  consumeLessonEscapeReset,
  isLessonSnapshotExpired,
  LESSON_CONTINUITY_MAX_IDLE_MS,
  LESSON_ESCAPE_RESET_STORAGE_KEY_PREFIX,
  LESSON_RESET_COUNTER_STORAGE_KEY_PREFIX,
  LESSON_RESUME_STORAGE_KEY_PREFIX,
  markLessonEscapeReset,
  readLessonResetCounterSnapshot,
  readLessonResumeSnapshot,
  readLessonRevealResumePayload,
  writeLessonResetCounterSnapshot,
  writeLessonResumeSnapshot,
  writeLessonRevealResumePayload,
} from "@/lib/quick-play-continuity";
import {
  resolveAnalysisDisplayScore,
  resolveTransientAnalysisFallback,
} from "@/lib/analysis-display";

describe("quick play trust-flow contracts", () => {
  const lessonId = "lesson-1";

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("persists and rehydrates lesson resume state", () => {
    writeLessonResumeSnapshot({
      lessonId,
      positionId: "pos-1",
      index: 2,
      phase: "reveal",
      resetsRemaining: 1,
      savedAt: Date.now(),
    });

    expect(readLessonResumeSnapshot(lessonId)).toEqual({
      lessonId,
      positionId: "pos-1",
      index: 2,
      phase: "reveal",
      resetsRemaining: 1,
      savedAt: expect.any(Number),
    });
  });

  it("keeps reset-counter continuity isolated per lesson", () => {
    writeLessonResetCounterSnapshot({
      lessonId,
      positionId: "pos-2",
      resetsRemaining: 2,
      savedAt: Date.now(),
    });

    expect(readLessonResetCounterSnapshot(lessonId)?.resetsRemaining).toBe(2);
    expect(window.localStorage.getItem(`${LESSON_RESET_COUNTER_STORAGE_KEY_PREFIX}:${lessonId}`)).toBeTruthy();
  });

  it("stores reveal resume payloads and sanitizes invalid payloads", () => {
    writeLessonRevealResumePayload({
      lessonId,
      positionId: "pos-3",
      index: 0,
      userTrialMoves: [{ san: "e4", from: "e2", to: "e4", promotion: null }],
      savedAt: Date.now(),
    });
    expect(readLessonRevealResumePayload(lessonId)?.userTrialMoves).toHaveLength(1);

    window.localStorage.setItem(
      `yourline.lesson.reveal.v1:${lessonId}`,
      JSON.stringify({
        lessonId,
        positionId: "pos-3",
        index: 0,
        userTrialMoves: [{ san: "bad", from: "z9", to: "e4" }],
        savedAt: Date.now(),
      }),
    );
    expect(readLessonRevealResumePayload(lessonId)).toBeNull();
  });

  it("marks and consumes lesson escape resets exactly once", () => {
    markLessonEscapeReset(lessonId);
    expect(window.sessionStorage.getItem(`${LESSON_ESCAPE_RESET_STORAGE_KEY_PREFIX}:${lessonId}`)).toBe("1");
    expect(consumeLessonEscapeReset(lessonId)).toBe(true);
    expect(consumeLessonEscapeReset(lessonId)).toBe(false);
  });

  it("expires stale lesson snapshots and clears continuity records", () => {
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + LESSON_CONTINUITY_MAX_IDLE_MS + 1);
    expect(isLessonSnapshotExpired(now)).toBe(true);

    window.localStorage.setItem(`${LESSON_RESUME_STORAGE_KEY_PREFIX}:${lessonId}`, '{"x":1}');
    window.localStorage.setItem(`${LESSON_RESET_COUNTER_STORAGE_KEY_PREFIX}:${lessonId}`, '{"x":1}');
    window.localStorage.setItem(`yourline.lesson.reveal.v1:${lessonId}`, '{"x":1}');
    clearLessonContinuitySnapshots(lessonId);

    expect(window.localStorage.getItem(`${LESSON_RESUME_STORAGE_KEY_PREFIX}:${lessonId}`)).toBeNull();
    expect(window.localStorage.getItem(`${LESSON_RESET_COUNTER_STORAGE_KEY_PREFIX}:${lessonId}`)).toBeNull();
    expect(window.localStorage.getItem(`yourline.lesson.reveal.v1:${lessonId}`)).toBeNull();
  });

  it("reuses transient analysis fallback only for the current or previous position", () => {
    const fallback = { fen: "prev-fen", score: 27, depth: 16, mateIn: null };
    expect(
      resolveTransientAnalysisFallback({
        fallback,
        currentFen: "next-fen",
        previousFen: "prev-fen",
        nowMs: 100,
        expiresAtMs: 101,
      }),
    ).toEqual(fallback);

    expect(
      resolveTransientAnalysisFallback({
        fallback,
        currentFen: "next-fen",
        previousFen: "prev-fen",
        nowMs: 102,
        expiresAtMs: 101,
      }),
    ).toBeNull();

    expect(
      resolveAnalysisDisplayScore({
        frame: { fen: "next-fen", scoreCp: null },
        fallback,
      }),
    ).toBe(27);
  });
});
