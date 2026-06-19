import { canUseClientStorage, removeStorageKey } from "@/lib/client-storage";
import {
  readSchema,
  registerStorageSchema,
  writeSchema,
  type StorageSchema,
} from "@/lib/storage-registry";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";

const TRAINING_PATH_PROGRESS_KEY = "yourline.trainingPathProgress.v2";

export type TrainingPathLessonProgress = {
  lessonId: string;
  attempts: number;
  bestAccuracy: number;
  lastAccuracy: number;
  bestStars: 0 | 1 | 2 | 3;
  updatedAt: number;
};

export type TrainingPathProgress = {
  lessons: Record<string, TrainingPathLessonProgress>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isStars(value: unknown): value is 0 | 1 | 2 | 3 {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isLessonProgress(value: unknown): value is TrainingPathLessonProgress {
  if (!isRecord(value)) return false;
  if (typeof value.lessonId !== "string" || value.lessonId.trim().length === 0) return false;
  if (!isFiniteNumber(value.attempts) || value.attempts < 0) return false;
  if (!isFiniteNumber(value.bestAccuracy) || value.bestAccuracy < 0 || value.bestAccuracy > 100) return false;
  if (!isFiniteNumber(value.lastAccuracy) || value.lastAccuracy < 0 || value.lastAccuracy > 100) return false;
  if (!isStars(value.bestStars)) return false;
  if (!isFiniteNumber(value.updatedAt) || value.updatedAt <= 0) return false;
  return true;
}

function isTrainingPathProgress(value: unknown): value is TrainingPathProgress {
  if (!isRecord(value)) return false;
  if (!isRecord(value.lessons)) return false;
  return Object.values(value.lessons).every(isLessonProgress);
}

const trainingPathProgressSchema: StorageSchema<TrainingPathProgress> = {
  id: "training_path_progress",
  key: TRAINING_PATH_PROGRESS_KEY,
  version: 2,
  fallback: { lessons: {} },
  validate: isTrainingPathProgress,
  migrate: (value) => (isTrainingPathProgress(value) ? value : null),
};

registerStorageSchema(trainingPathProgressSchema);

const VALID_LESSON_IDS = new Set(
  TRAINING_PATH_LAUNCH_UNITS.flatMap((unit) => unit.lessons.map((lesson) => lesson.id)),
);

function canUseStorage() {
  return canUseClientStorage();
}

function clampAccuracy(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function computeLessonStarsFromAccuracy(accuracy: number): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(accuracy)) return 0;
  if (accuracy >= 85) return 3;
  if (accuracy >= 75) return 2;
  if (accuracy >= 60) return 1;
  return 0;
}

export function readTrainingPathProgress(): TrainingPathProgress {
  if (!canUseStorage()) return { lessons: {} };
  const progress = readSchema(trainingPathProgressSchema);
  let hasRemovedLessons = false;
  const prunedLessons: Record<string, TrainingPathLessonProgress> = {};

  for (const [lessonId, lessonProgress] of Object.entries(progress.lessons)) {
    if (!VALID_LESSON_IDS.has(lessonId)) {
      hasRemovedLessons = true;
      continue;
    }
    prunedLessons[lessonId] = lessonProgress;
  }

  if (!hasRemovedLessons) {
    return progress;
  }

  const prunedProgress: TrainingPathProgress = { lessons: prunedLessons };
  writeSchema(trainingPathProgressSchema, prunedProgress);
  return prunedProgress;
}

export function readTrainingPathLessonProgress(
  lessonId: string,
): TrainingPathLessonProgress | null {
  const progress = readTrainingPathProgress();
  return progress.lessons[lessonId] ?? null;
}

export function writeTrainingPathProgress(progress: TrainingPathProgress): void {
  if (!canUseStorage()) return;
  writeSchema(trainingPathProgressSchema, progress);
}

export function recordTrainingPathLessonResult(params: {
  lessonId: string;
  accuracy: number;
}): TrainingPathLessonProgress {
  const lessonId = params.lessonId.trim();
  const normalizedAccuracy = clampAccuracy(params.accuracy);
  const stars = computeLessonStarsFromAccuracy(normalizedAccuracy);

  const progress = readTrainingPathProgress();
  const existing = progress.lessons[lessonId];
  const nextEntry: TrainingPathLessonProgress = {
    lessonId,
    attempts: (existing?.attempts ?? 0) + 1,
    bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, normalizedAccuracy),
    lastAccuracy: normalizedAccuracy,
    bestStars: Math.max(existing?.bestStars ?? 0, stars) as 0 | 1 | 2 | 3,
    updatedAt: Date.now(),
  };

  writeTrainingPathProgress({
    lessons: {
      ...progress.lessons,
      [lessonId]: nextEntry,
    },
  });

  return nextEntry;
}

export function clearTrainingPathProgress(): void {
  if (!canUseStorage()) return;
  removeStorageKey(TRAINING_PATH_PROGRESS_KEY);
}
