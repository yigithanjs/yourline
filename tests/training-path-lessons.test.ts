import { describe, expect, it } from "vitest";
import {
  TRAINING_PATH_COMING_SOON_UNITS,
  TRAINING_PATH_LAUNCH_UNITS,
  TRAINING_PATH_UNITS,
  findTrainingPathLesson,
} from "@/lib/training-path-lessons";

describe("training path curriculum consolidation", () => {
  it("exposes expected unit counts", () => {
    expect(TRAINING_PATH_UNITS).toHaveLength(11);
    expect(TRAINING_PATH_LAUNCH_UNITS).toHaveLength(11);
    expect(TRAINING_PATH_COMING_SOON_UNITS).toHaveLength(0);
  });

  it("keeps origins unit first with chronological lesson order", () => {
    const originsUnit = TRAINING_PATH_LAUNCH_UNITS[0];
    expect(originsUnit?.id).toBe("origins-of-modern-chess");
    expect(originsUnit?.lessons.map((lesson) => lesson.title)).toEqual([
      "Greco",
      "Philidor",
    ]);
  });

  it("removes winning-like-a-champion from launch path", () => {
    const removed = TRAINING_PATH_LAUNCH_UNITS.find((unit) => unit.id === "winning-like-a-champion");
    expect(removed).toBeUndefined();
  });

  it("keeps world championship battles at 26 lessons", () => {
    const worldChampionshipUnit = TRAINING_PATH_LAUNCH_UNITS.find(
      (unit) => unit.id === "world-championship-battles",
    );
    expect(worldChampionshipUnit).toBeDefined();
    expect(worldChampionshipUnit?.lessons).toHaveLength(26);
  });

  it("keeps engine battles trimmed to requested 4 lessons", () => {
    const engineUnit = TRAINING_PATH_LAUNCH_UNITS.find((unit) => unit.id === "engine-battles");
    expect(engineUnit?.lessons).toHaveLength(4);
  });

  it("includes Savielly Tartakower lesson in hypermodern era", () => {
    const hypermodernUnit = TRAINING_PATH_LAUNCH_UNITS.find((unit) => unit.id === "hypermodern-era");
    expect(hypermodernUnit).toBeDefined();
    const tartakowerLesson = hypermodernUnit?.lessons.find(
      (lesson) => lesson.id === "hypermodern-era-savielly-tartakower",
    );
    expect(tartakowerLesson).toBeDefined();
    expect(tartakowerLesson?.filters.masterNameContains).toBe("Tartakower");
  });

  it("enforces launch lesson contracts", () => {
    const launchLessons = TRAINING_PATH_LAUNCH_UNITS.flatMap((unit) => unit.lessons);

    for (const lesson of launchLessons) {
      expect(lesson.type).toBe("lesson");
      expect(lesson.targetCount).toBe(5);
      expect(lesson.filters.phase).toBe("middlegame");
    }

    const lessonIds = launchLessons.map((lesson) => lesson.id);
    expect(new Set(lessonIds).size).toBe(lessonIds.length);
  });

  it("keeps coming soon units lessonless", () => {
    for (const unit of TRAINING_PATH_COMING_SOON_UNITS) {
      expect(unit.lessons).toHaveLength(0);
    }
  });

  it("resolves launch lessons and rejects unknown ids", () => {
    const knownLessonId = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[0]?.id;
    expect(knownLessonId).toBeDefined();

    if (!knownLessonId) {
      throw new Error("Expected at least one launch lesson");
    }

    const resolved = findTrainingPathLesson(knownLessonId);
    expect(resolved).not.toBeNull();
    expect(resolved?.lesson.id).toBe(knownLessonId);

    expect(findTrainingPathLesson("non-existent-lesson-id")).toBeNull();
  });
});
