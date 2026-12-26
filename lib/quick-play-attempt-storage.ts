import type { QuickPlayPuzzleRecord } from "@/lib/quick-play-feedback";
import { parsePositionRow, type PositionRow } from "@/lib/position-row";

const LESSON_ATTEMPT_STORAGE_KEY_PREFIX = "yourline.lesson.attempt.v1";

export type LessonAttemptSnapshot = {
  lessonId: string;
  attemptId: string;
  scores?: QuickPlayPuzzleRecord[];
  positions: PositionRow[];
  savedAt: number;
};

export type HydratedLessonAttemptState = {
  positions: PositionRow[] | null;
  source: "reset" | "storage" | "fresh" | "empty";
};

function lessonAttemptStorageKey(lessonId: string): string {
  return `${LESSON_ATTEMPT_STORAGE_KEY_PREFIX}:${lessonId}`;
}

function createLessonAttemptId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `attempt_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
}

export function readLessonAttemptSnapshot(lessonId: string): LessonAttemptSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lessonAttemptStorageKey(lessonId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Partial<LessonAttemptSnapshot>;
    if (record.lessonId !== lessonId) return null;
    if (typeof record.attemptId !== "string" || !record.attemptId.trim()) return null;
    if (typeof record.savedAt !== "number" || !Number.isFinite(record.savedAt)) return null;
    if (!Array.isArray(record.positions) || record.positions.length === 0) return null;
    const positions: PositionRow[] = [];
    for (const entry of record.positions) {
      const parsedRow = parsePositionRow(entry);
      if (!parsedRow) return null;
      positions.push(parsedRow);
    }
    const scores = new Map<number, QuickPlayPuzzleRecord>();
    if (Array.isArray(record.scores)) {
      for (const score of record.scores) {
        if (!score || score.scoreVersion !== 2 || !Number.isInteger(score.puzzleIndex) ||
            !score.positionId || positions[score.puzzleIndex - 1]?.id !== score.positionId ||
            !Number.isFinite(score.puzzleAccuracy) || score.puzzleAccuracy < 0 || score.puzzleAccuracy > 100 ||
            !["exact_match", "better_than_game", "acceptable", "slightly_worse", "significantly_worse"].includes(score.tier)) continue;
        scores.set(score.puzzleIndex, score);
      }
    }
    return {
      ...(scores.size ? { scores: Array.from(scores.values()) } : {}),
      lessonId: record.lessonId,
      attemptId: record.attemptId,
      positions,
      savedAt: record.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeLessonAttemptSnapshot(snapshot: LessonAttemptSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      lessonAttemptStorageKey(snapshot.lessonId),
      JSON.stringify(snapshot),
    );
  } catch {
    // Best effort cache for lesson-attempt continuity.
  }
}

export function clearLessonAttemptSnapshot(lessonId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(lessonAttemptStorageKey(lessonId));
  } catch {
    // Best effort cache clear.
  }
}

export function hydrateLessonAttemptState(params: {
  lessonId: string;
  incomingPositions: PositionRow[];
  resetCurrentAttempt: boolean;
}): HydratedLessonAttemptState {
  const { lessonId, incomingPositions, resetCurrentAttempt } = params;

  if (resetCurrentAttempt) {
    clearLessonAttemptSnapshot(lessonId);
    if (incomingPositions.length > 0) {
      writeLessonAttemptSnapshot({
        lessonId,
        attemptId: createLessonAttemptId(),
        positions: incomingPositions,
        savedAt: Date.now(),
      });
      return {
        positions: incomingPositions,
        source: "reset",
      };
    }
    return {
      positions: null,
      source: "reset",
    };
  }

  const storedAttempt = readLessonAttemptSnapshot(lessonId);
  if (storedAttempt && storedAttempt.positions.length > 0) {
    return {
      positions: storedAttempt.positions,
      source: "storage",
    };
  }

  if (incomingPositions.length > 0) {
    writeLessonAttemptSnapshot({
      lessonId,
      attemptId: createLessonAttemptId(),
      positions: incomingPositions,
      savedAt: Date.now(),
    });
    return {
      positions: incomingPositions,
      source: "fresh",
    };
  }

  return {
    positions: null,
    source: "empty",
  };
}
