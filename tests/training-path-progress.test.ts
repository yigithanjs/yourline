import { beforeEach, describe, expect, it } from "vitest";
import {
  clearTrainingPathProgress,
  readTrainingPathProgress,
  readTrainingPathLessonProgress,
  recordTrainingPathLessonResult,
} from "@/lib/training-path-progress";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";

const firstLessonId = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[0]?.id ?? "";
const secondLessonId = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[1]?.id ?? firstLessonId;

describe("training path progress", () => {
  beforeEach(() => {
    const localStore = new Map<string, string>();
    const localStorageMock: Storage = {
      getItem: (key) => localStore.get(key) ?? null,
      setItem: (key, value) => {
        localStore.set(key, value);
      },
      removeItem: (key) => {
        localStore.delete(key);
      },
      clear: () => {
        localStore.clear();
      },
      key: (index) => Array.from(localStore.keys())[index] ?? null,
      get length() {
        return localStore.size;
      },
    };
    Object.defineProperty(window, "localStorage", {
      value: localStorageMock,
      configurable: true,
      writable: true,
    });
    clearTrainingPathProgress();
  });

  it("keeps best stars and best accuracy across retries", () => {
    const lessonId = firstLessonId;

    const first = recordTrainingPathLessonResult({
      lessonId,
      accuracy: 78,
    });
    expect(first.bestStars).toBe(2);
    expect(first.bestAccuracy).toBe(78);
    expect(first.lastAccuracy).toBe(78);
    expect(first.attempts).toBe(1);

    const second = recordTrainingPathLessonResult({
      lessonId,
      accuracy: 63,
    });
    expect(second.bestStars).toBe(2);
    expect(second.bestAccuracy).toBe(78);
    expect(second.lastAccuracy).toBe(63);
    expect(second.attempts).toBe(2);

    const stored = readTrainingPathLessonProgress(lessonId);
    expect(stored).not.toBeNull();
    expect(stored?.bestStars).toBe(2);
    expect(stored?.bestAccuracy).toBe(78);
    expect(stored?.lastAccuracy).toBe(63);
    expect(stored?.attempts).toBe(2);
  });

  it("updates best stars when user beats previous best", () => {
    const lessonId = secondLessonId;
    recordTrainingPathLessonResult({ lessonId, accuracy: 74 }); // 1 star
    const upgraded = recordTrainingPathLessonResult({ lessonId, accuracy: 86 }); // 3 stars

    expect(upgraded.bestStars).toBe(3);
    expect(upgraded.bestAccuracy).toBe(86);
    expect(upgraded.lastAccuracy).toBe(86);
    expect(upgraded.attempts).toBe(2);
  });

  it("keeps retired lessons on disk without showing them on the path", () => {
    window.localStorage.setItem(
      "yourline.trainingPathProgress.v2",
      JSON.stringify({
        lessons: {
          "legacy-removed-lesson": {
            lessonId: "legacy-removed-lesson",
            attempts: 2,
            bestAccuracy: 80,
            lastAccuracy: 75,
            bestStars: 2,
            updatedAt: Date.now(),
          },
          [firstLessonId]: {
            lessonId: firstLessonId,
            attempts: 1,
            bestAccuracy: 82,
            lastAccuracy: 82,
            bestStars: 2,
            updatedAt: Date.now(),
          },
        },
      }),
    );

    const progress = readTrainingPathProgress();
    expect(progress.lessons["legacy-removed-lesson"]).toBeUndefined();
    expect(progress.lessons[firstLessonId]).toBeDefined();
    recordTrainingPathLessonResult({ lessonId: firstLessonId, accuracy: 90 });
    expect(localStorage.getItem("yourline.trainingPathProgress.v2")).toContain("legacy-removed-lesson");
  });
});
