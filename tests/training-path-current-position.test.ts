import { describe, expect, it } from "vitest";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";
import {
  resolveTrainingPathCurrentPosition,
  resolveTrainingPathCurrentPositionFromLessonIds,
} from "@/lib/training-path-current-position";

const launchSequence = TRAINING_PATH_LAUNCH_UNITS.flatMap((unit) =>
  unit.lessons.map((lesson) => ({
    unitId: unit.id,
    lessonId: lesson.id,
  })),
);

describe("training path current position", () => {
  it("defaults to the first launch lesson when the user has no progress", () => {
    const firstLaunchLesson = launchSequence[0];
    const position = resolveTrainingPathCurrentPosition({ lessons: {} });

    expect(position.currentUnitId).toBe(firstLaunchLesson?.unitId ?? null);
    expect(position.currentLessonId).toBe(firstLaunchLesson?.lessonId ?? null);
    expect(position.completedAllLaunchLessons).toBe(false);
  });

  it("returns the first missing lesson inside the current unit", () => {
    const firstLaunchLesson = launchSequence[0];
    const secondLaunchLesson = launchSequence[1];

    expect(firstLaunchLesson).toBeDefined();
    expect(secondLaunchLesson).toBeDefined();

    const position = resolveTrainingPathCurrentPositionFromLessonIds([
      firstLaunchLesson?.lessonId ?? "",
    ]);

    expect(position.currentUnitId).toBe(secondLaunchLesson?.unitId ?? null);
    expect(position.currentLessonId).toBe(secondLaunchLesson?.lessonId ?? null);
    expect(position.completedAllLaunchLessons).toBe(false);
  });

  it("advances to the next unit once the current launch unit is fully completed", () => {
    const firstUnit = TRAINING_PATH_LAUNCH_UNITS[0];
    const secondUnit = TRAINING_PATH_LAUNCH_UNITS[1];

    expect(firstUnit).toBeDefined();
    expect(secondUnit?.lessons[0]).toBeDefined();

    const position = resolveTrainingPathCurrentPositionFromLessonIds(
      firstUnit?.lessons.map((lesson) => lesson.id) ?? [],
    );

    expect(position.currentUnitId).toBe(secondUnit?.id ?? null);
    expect(position.currentLessonId).toBe(secondUnit?.lessons[0]?.id ?? null);
    expect(position.completedAllLaunchLessons).toBe(false);
  });

  it("returns the final launch lesson when all launch lessons are completed", () => {
    const lastLaunchLesson = launchSequence[launchSequence.length - 1];
    const position = resolveTrainingPathCurrentPositionFromLessonIds(
      launchSequence.map((entry) => entry.lessonId),
    );

    expect(position.currentUnitId).toBe(lastLaunchLesson?.unitId ?? null);
    expect(position.currentLessonId).toBe(lastLaunchLesson?.lessonId ?? null);
    expect(position.completedAllLaunchLessons).toBe(true);
  });
});
