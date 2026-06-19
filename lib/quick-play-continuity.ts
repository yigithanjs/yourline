import { getInitialResetsRemaining, QUICK_PLAY_MAX_RESETS } from "@/lib/quick-play-reset-counter";

export const LESSON_RESUME_STORAGE_KEY_PREFIX = "yourline.lesson.resume.v1";
export const LESSON_REVEAL_RESUME_STORAGE_KEY_PREFIX = "yourline.lesson.reveal.v1";
export const LESSON_RESET_COUNTER_STORAGE_KEY_PREFIX = "yourline.lesson.reset-counter.v1";
export const LESSON_ESCAPE_RESET_STORAGE_KEY_PREFIX = "yourline.lesson.escape-reset.v1";
export const LESSON_CONTINUITY_MAX_IDLE_MS = 30 * 60 * 1000;

export type LessonResumeSnapshot = {
  lessonId: string;
  positionId: string;
  index: number;
  phase: "play" | "reveal";
  resetsRemaining: number;
  savedAt: number;
};

export type FullGameMoveLike = {
  san: string;
  from: string;
  to: string;
  promotion?: string | null;
};

export type LessonRevealResumePayload = {
  lessonId: string;
  positionId: string;
  index: number;
  userTrialMoves: FullGameMoveLike[];
  savedAt: number;
};

export type LessonResetCounterSnapshot = {
  lessonId: string;
  positionId: string;
  resetsRemaining: number;
  savedAt: number;
};

function lessonResumeStorageKey(lessonId: string): string {
  return `${LESSON_RESUME_STORAGE_KEY_PREFIX}:${lessonId}`;
}

function lessonRevealResumeStorageKey(lessonId: string): string {
  return `${LESSON_REVEAL_RESUME_STORAGE_KEY_PREFIX}:${lessonId}`;
}

function lessonResetCounterStorageKey(lessonId: string): string {
  return `${LESSON_RESET_COUNTER_STORAGE_KEY_PREFIX}:${lessonId}`;
}

function lessonEscapeResetStorageKey(lessonId: string): string {
  return `${LESSON_ESCAPE_RESET_STORAGE_KEY_PREFIX}:${lessonId}`;
}

function isSerializableFullGameMove(value: unknown): value is FullGameMoveLike {
  if (!value || typeof value !== "object") return false;
  const move = value as Partial<FullGameMoveLike>;
  if (typeof move.san !== "string" || !move.san.trim()) return false;
  if (typeof move.from !== "string" || !/^[a-h][1-8]$/.test(move.from)) return false;
  if (typeof move.to !== "string" || !/^[a-h][1-8]$/.test(move.to)) return false;
  if (
    move.promotion !== undefined &&
    move.promotion !== null &&
    (typeof move.promotion !== "string" || !/^[qrbn]$/i.test(move.promotion))
  ) {
    return false;
  }
  return true;
}

export function markLessonEscapeReset(lessonId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(lessonEscapeResetStorageKey(lessonId), "1");
  } catch {
    // Best effort flag.
  }
}

export function consumeLessonEscapeReset(lessonId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const key = lessonEscapeResetStorageKey(lessonId);
    const value = window.sessionStorage.getItem(key);
    if (value !== "1") return false;
    window.sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function isLessonSnapshotExpired(savedAt: number): boolean {
  return Date.now() - savedAt > LESSON_CONTINUITY_MAX_IDLE_MS;
}

export function clearLessonResumeSnapshot(lessonId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(lessonResumeStorageKey(lessonId));
  } catch {
    // Best effort cache clear.
  }
}

export function readLessonResumeSnapshot(
  lessonId: string,
  onExpired?: () => void,
): LessonResumeSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lessonResumeStorageKey(lessonId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Partial<LessonResumeSnapshot>;
    if (record.lessonId !== lessonId) return null;
    if (typeof record.positionId !== "string" || !record.positionId.trim()) return null;
    if (typeof record.index !== "number" || !Number.isFinite(record.index) || record.index < 0) {
      return null;
    }
    if (record.phase !== "play" && record.phase !== "reveal") return null;
    const parsedResetsRemaining =
      typeof record.resetsRemaining === "number" && Number.isFinite(record.resetsRemaining)
        ? Math.max(0, Math.min(QUICK_PLAY_MAX_RESETS, Math.floor(record.resetsRemaining)))
        : getInitialResetsRemaining();
    if (typeof record.savedAt !== "number" || !Number.isFinite(record.savedAt)) return null;
    if (isLessonSnapshotExpired(record.savedAt)) {
      clearLessonResumeSnapshot(lessonId);
      clearLessonRevealResumePayload(lessonId);
      clearLessonResetCounterSnapshot(lessonId);
      onExpired?.();
      return null;
    }
    return {
      lessonId: record.lessonId,
      positionId: record.positionId,
      index: Math.max(0, Math.floor(record.index)),
      phase: record.phase,
      resetsRemaining: parsedResetsRemaining,
      savedAt: record.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeLessonResumeSnapshot(snapshot: LessonResumeSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(lessonResumeStorageKey(snapshot.lessonId), JSON.stringify(snapshot));
  } catch {
    // Best effort cache for lesson continuity.
  }
}

export function readLessonRevealResumePayload(lessonId: string): LessonRevealResumePayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lessonRevealResumeStorageKey(lessonId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Partial<LessonRevealResumePayload>;
    if (record.lessonId !== lessonId) return null;
    if (typeof record.positionId !== "string" || !record.positionId.trim()) return null;
    if (typeof record.index !== "number" || !Number.isFinite(record.index) || record.index < 0) {
      return null;
    }
    if (!Array.isArray(record.userTrialMoves)) return null;
    const userTrialMoves: FullGameMoveLike[] = [];
    for (const entry of record.userTrialMoves) {
      if (!isSerializableFullGameMove(entry)) return null;
      userTrialMoves.push({
        san: entry.san,
        from: entry.from,
        to: entry.to,
        promotion: entry.promotion ?? null,
      });
    }
    if (typeof record.savedAt !== "number" || !Number.isFinite(record.savedAt)) return null;
    if (isLessonSnapshotExpired(record.savedAt)) {
      clearLessonRevealResumePayload(lessonId);
      return null;
    }
    return {
      lessonId: record.lessonId,
      positionId: record.positionId,
      index: Math.max(0, Math.floor(record.index)),
      userTrialMoves,
      savedAt: record.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeLessonRevealResumePayload(payload: LessonRevealResumePayload): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(lessonRevealResumeStorageKey(payload.lessonId), JSON.stringify(payload));
  } catch {
    // Best effort cache for reveal continuity.
  }
}

export function clearLessonRevealResumePayload(lessonId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(lessonRevealResumeStorageKey(lessonId));
  } catch {
    // Best effort cache clear.
  }
}

export function readLessonResetCounterSnapshot(
  lessonId: string,
): LessonResetCounterSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lessonResetCounterStorageKey(lessonId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Partial<LessonResetCounterSnapshot>;
    if (record.lessonId !== lessonId) return null;
    if (typeof record.positionId !== "string" || !record.positionId.trim()) return null;
    if (
      typeof record.resetsRemaining !== "number" ||
      !Number.isFinite(record.resetsRemaining)
    ) {
      return null;
    }
    if (typeof record.savedAt !== "number" || !Number.isFinite(record.savedAt)) return null;
    if (isLessonSnapshotExpired(record.savedAt)) {
      clearLessonResetCounterSnapshot(lessonId);
      return null;
    }
    return {
      lessonId: record.lessonId,
      positionId: record.positionId,
      resetsRemaining: Math.max(0, Math.min(QUICK_PLAY_MAX_RESETS, Math.floor(record.resetsRemaining))),
      savedAt: record.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeLessonResetCounterSnapshot(snapshot: LessonResetCounterSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      lessonResetCounterStorageKey(snapshot.lessonId),
      JSON.stringify(snapshot),
    );
  } catch {
    // Best effort cache for reset counter continuity.
  }
}

export function clearLessonResetCounterSnapshot(lessonId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(lessonResetCounterStorageKey(lessonId));
  } catch {
    // Best effort cache clear.
  }
}

export function clearLessonContinuitySnapshots(lessonId: string): void {
  clearLessonResumeSnapshot(lessonId);
  clearLessonRevealResumePayload(lessonId);
  clearLessonResetCounterSnapshot(lessonId);
}
