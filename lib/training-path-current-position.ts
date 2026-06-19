import { TRAINING_PATH_LAUNCH_UNITS } from "./training-path-lessons.ts";
import type { TrainingPathProgress } from "./training-path-progress.ts";

export type TrainingPathCurrentPosition = {
  currentUnitId: string | null;
  currentLessonId: string | null;
  completedAllLaunchLessons: boolean;
};

const TRAINING_PATH_LAUNCH_SEQUENCE = TRAINING_PATH_LAUNCH_UNITS.flatMap((unit) =>
  unit.lessons.map((lesson) => ({
    unitId: unit.id,
    lessonId: lesson.id,
  })),
);

const FIRST_LAUNCH_POSITION = TRAINING_PATH_LAUNCH_SEQUENCE[0] ?? null;
const LAST_LAUNCH_POSITION =
  TRAINING_PATH_LAUNCH_SEQUENCE[TRAINING_PATH_LAUNCH_SEQUENCE.length - 1] ?? null;
const VALID_LAUNCH_LESSON_IDS = new Set(
  TRAINING_PATH_LAUNCH_SEQUENCE.map((entry) => entry.lessonId),
);

function normalizeCompletedLessonIds(lessonIds: Iterable<string>): Set<string> {
  const completed = new Set<string>();
  for (const lessonId of lessonIds) {
    if (!VALID_LAUNCH_LESSON_IDS.has(lessonId)) continue;
    completed.add(lessonId);
  }
  return completed;
}

export function resolveTrainingPathCurrentPositionFromLessonIds(
  lessonIds: Iterable<string>,
): TrainingPathCurrentPosition {
  if (!FIRST_LAUNCH_POSITION || !LAST_LAUNCH_POSITION) {
    return {
      currentUnitId: null,
      currentLessonId: null,
      completedAllLaunchLessons: false,
    };
  }

  const completedLessonIds = normalizeCompletedLessonIds(lessonIds);

  for (const entry of TRAINING_PATH_LAUNCH_SEQUENCE) {
    if (completedLessonIds.has(entry.lessonId)) continue;
    return {
      currentUnitId: entry.unitId,
      currentLessonId: entry.lessonId,
      completedAllLaunchLessons: false,
    };
  }

  return {
    currentUnitId: LAST_LAUNCH_POSITION.unitId,
    currentLessonId: LAST_LAUNCH_POSITION.lessonId,
    completedAllLaunchLessons: true,
  };
}

export function resolveTrainingPathCurrentPosition(
  progress: Pick<TrainingPathProgress, "lessons">,
): TrainingPathCurrentPosition {
  return resolveTrainingPathCurrentPositionFromLessonIds(Object.keys(progress.lessons));
}
