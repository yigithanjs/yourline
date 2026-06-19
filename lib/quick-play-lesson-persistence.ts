import {
  clearLessonContinuitySnapshots,
  clearLessonResetCounterSnapshot,
  clearLessonResumeSnapshot,
  clearLessonRevealResumePayload,
  readLessonResumeSnapshot,
  readLessonResetCounterSnapshot,
  readLessonRevealResumePayload,
  writeLessonResetCounterSnapshot,
  writeLessonResumeSnapshot,
  writeLessonRevealResumePayload,
  type FullGameMoveLike,
  type LessonResetCounterSnapshot,
  type LessonResumeSnapshot,
  type LessonRevealResumePayload,
} from "@/lib/quick-play-continuity";
import {
  clearLessonAttemptSnapshot,
} from "@/lib/quick-play-attempt-storage";

export type QuickPlayLessonPersistencePhase = "play" | "summary" | "reveal" | "done";

export function clearQuickPlayLessonLocalState(lessonId: string): void {
  clearLessonAttemptSnapshot(lessonId);
  clearLessonContinuitySnapshots(lessonId);
}

export function clearQuickPlayLessonResumeArtifacts(lessonId: string): void {
  clearLessonResumeSnapshot(lessonId);
  clearLessonRevealResumePayload(lessonId);
  clearLessonResetCounterSnapshot(lessonId);
}

export function readQuickPlayLessonResumeSnapshot(
  lessonId: string,
): LessonResumeSnapshot | null {
  return readLessonResumeSnapshot(lessonId, () => clearLessonAttemptSnapshot(lessonId));
}

export function readQuickPlayLessonResetCounterSnapshot(
  lessonId: string,
): LessonResetCounterSnapshot | null {
  return readLessonResetCounterSnapshot(lessonId);
}

export function readQuickPlayLessonRevealPayload(
  lessonId: string,
): LessonRevealResumePayload | null {
  return readLessonRevealResumePayload(lessonId);
}

export function syncQuickPlayLessonResumeSnapshot(params: {
  lessonId: string | null;
  positionId: string | null;
  index: number;
  phase: QuickPlayLessonPersistencePhase;
  resetsRemaining: number;
  initialized: boolean;
  persistRevealPhase?: boolean;
}): void {
  const { lessonId, positionId, index, phase, resetsRemaining, initialized, persistRevealPhase } = params;
  if (!lessonId || !positionId || !initialized) return;
  if (phase === "done") {
    clearLessonResumeSnapshot(lessonId);
    return;
  }
  writeLessonResumeSnapshot({
    lessonId,
    positionId,
    index,
    phase: phase === "play" && !persistRevealPhase ? "play" : "reveal",
    resetsRemaining,
    savedAt: Date.now(),
  });
}

export function syncQuickPlayLessonResetCounterSnapshot(params: {
  lessonId: string | null;
  positionId: string | null;
  phase: QuickPlayLessonPersistencePhase;
  resetsRemaining: number;
  initialized: boolean;
}): void {
  const { lessonId, positionId, phase, resetsRemaining, initialized } = params;
  if (!lessonId || !positionId || !initialized) return;
  if (phase === "done") {
    clearLessonResetCounterSnapshot(lessonId);
    return;
  }
  writeLessonResetCounterSnapshot({
    lessonId,
    positionId,
    resetsRemaining,
    savedAt: Date.now(),
  });
}

export function syncQuickPlayLessonRevealPayload(params: {
  lessonId: string | null;
  positionId: string | null;
  index: number;
  phase: QuickPlayLessonPersistencePhase;
  userTrialMoves: FullGameMoveLike[];
  initialized: boolean;
}): void {
  const { lessonId, positionId, index, phase, userTrialMoves, initialized } = params;
  if (!lessonId || !positionId || !initialized) return;
  if (phase !== "summary" && phase !== "reveal") return;
  writeLessonRevealResumePayload({
    lessonId,
    positionId,
    index,
    userTrialMoves,
    savedAt: Date.now(),
  });
}
