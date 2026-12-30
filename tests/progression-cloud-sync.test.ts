import { beforeEach, describe, expect, it } from "vitest";
import { __testing__ } from "@/lib/progression-cloud-sync";
import { ensureLocalProgressionScope } from "@/lib/progression-cloud-sync-metadata";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";
import { writeTrainingPathProgress } from "@/lib/training-path-progress";
import {
  clearWeakPositionQueue,
  readWeakPositionQueue,
  replaceWeakPositionQueue,
  type WeakPositionReview,
} from "@/lib/training-spaced-repetition";

const launchSequence = TRAINING_PATH_LAUNCH_UNITS.flatMap((unit) =>
  unit.lessons.map((lesson) => ({
    unitId: unit.id,
    lessonId: lesson.id,
  })),
);

describe("progression cloud sync merge helpers", () => {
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
    clearWeakPositionQueue();
  });

  it("keeps user_progress counters monotonic and handles week-key rollover", () => {
    const sameWeek = __testing__.mergeUserProgressRows(
      {
        currentUnitId: "unit-local",
        currentLessonId: "lesson-local",
        streakDays: 2,
        streakAnchorDate: "2026-02-18",
        totalSessions: 5,
        sessionsThisWeek: 2,
        sessionsWeekKey: "2026-02-15",
        updatedAt: 2_000,
      },
      {
        current_unit_id: "unit-cloud",
        current_lesson_id: "lesson-cloud",
        streak_days: 4,
        streak_anchor_date: "2026-02-18",
        total_sessions: 7,
        sessions_this_week: 1,
        sessions_week_key: "2026-02-15",
        updated_at: new Date(1_000).toISOString(),
      },
    );

    expect(sameWeek.merged.totalSessions).toBe(7);
    expect(sameWeek.merged.sessionsThisWeek).toBe(2);
    expect(sameWeek.merged.currentLessonId).toBe("lesson-local");

    const weekRollover = __testing__.mergeUserProgressRows(
      {
        currentUnitId: null,
        currentLessonId: null,
        streakDays: 1,
        streakAnchorDate: "2026-02-10",
        totalSessions: 9,
        sessionsThisWeek: 6,
        sessionsWeekKey: "2026-02-08",
        updatedAt: 1_000,
      },
      {
        current_unit_id: null,
        current_lesson_id: null,
        streak_days: 1,
        streak_anchor_date: "2026-02-17",
        total_sessions: 8,
        sessions_this_week: 3,
        sessions_week_key: "2026-02-15",
        updated_at: new Date(900).toISOString(),
      },
    );

    expect(weekRollover.merged.totalSessions).toBe(9);
    expect(weekRollover.merged.sessionsWeekKey).toBe("2026-02-15");
    expect(weekRollover.merged.sessionsThisWeek).toBe(3);
  });

  it("unions daily quest completion IDs and recomputes all_completed", () => {
    const merged = __testing__.mergeDailyQuestEntries(
      {
        days: {
          "2026-02-21": {
            dayKey: "2026-02-21",
            completedQuestIds: ["complete_any_training_session"],
            allCompleted: false,
            updatedAt: 100,
          },
        },
      },
      [
        {
          day_key: "2026-02-21",
          completed_quest_ids: ["earn_1_star_any_session", "run_cleanup_set"],
          all_completed: false,
          updated_at: new Date(200).toISOString(),
        },
      ],
    );

    expect(merged.merged.days["2026-02-21"]?.completedQuestIds).toEqual([
      "complete_any_training_session",
    ]);
    expect(merged.merged.days["2026-02-21"]?.allCompleted).toBe(true);
  });

  it("prefers newer weak-queue tombstones and allows newer active re-add", () => {
    const localActive: WeakPositionReview[] = [
      {
        positionId: "11111111-1111-4111-8111-111111111111",
        nextReviewAt: 1_000,
        intervalDays: 1,
        easeFactor: 1.7,
        attempts: 1,
        lastAccuracy: 40,
        fingerprintSlug: null,
        deletedAt: null,
        updatedAt: 100,
      },
    ];

    const cloudDeleted = __testing__.mergeWeakQueueItems(localActive, [
      {
        position_id: "11111111-1111-4111-8111-111111111111",
        next_review_at: new Date(1_000).toISOString(),
        interval_days: 1,
        ease_factor: 1.7,
        attempts: 1,
        last_accuracy: 40,
        fingerprint_slug: null,
        deleted_at: new Date(2_000).toISOString(),
        updated_at: new Date(2_000).toISOString(),
      },
    ]);
    expect((cloudDeleted.merged[0]?.deletedAt ?? 0) > 0).toBe(true);

    const localReadded: WeakPositionReview[] = [
      {
        positionId: "11111111-1111-4111-8111-111111111111",
        nextReviewAt: 5_000,
        intervalDays: 2,
        easeFactor: 1.8,
        attempts: 2,
        lastAccuracy: 90,
        fingerprintSlug: null,
        deletedAt: null,
        updatedAt: 3_000,
      },
    ];
    const revived = __testing__.mergeWeakQueueItems(localReadded, [
      {
        position_id: "11111111-1111-4111-8111-111111111111",
        next_review_at: new Date(1_000).toISOString(),
        interval_days: 1,
        ease_factor: 1.7,
        attempts: 1,
        last_accuracy: 40,
        fingerprint_slug: null,
        deleted_at: new Date(2_000).toISOString(),
        updated_at: new Date(2_000).toISOString(),
      },
    ]);
    expect(revived.merged[0]?.deletedAt ?? null).toBeNull();
    expect(revived.merged[0]?.lastAccuracy).toBe(90);
  });

  it("retries failed initial domains from the beginning after another domain synced", () => {
    window.localStorage.setItem("yourline.progression.sync-meta.v1", JSON.stringify({
      version: 2, lastPullAt: 1000, lastPushAt: 2000,
      lastPullAtByDomain: { user_weak_queue: null, user_progress: 900 },
      lastPushAtByDomain: { user_weak_queue: null },
    }));
    const metadata = __testing__.readSyncMetadata();
    expect(metadata.lastPullAtByDomain.user_weak_queue).toBeNull();
    expect(metadata.lastPushAtByDomain.user_weak_queue).toBeNull();
    expect(metadata.lastPullAtByDomain.user_progress).toBe(900);
  });

  it("migrates legacy sync metadata into per-domain cursors", () => {
    window.localStorage.setItem(
      "yourline.progression.sync-meta.v1",
      JSON.stringify({
        version: 1,
        lastPullAt: 1_000,
        lastPushAt: 2_000,
        syncVersion: 7,
      }),
    );

    const metadata = __testing__.readSyncMetadata();

    expect(metadata.version).toBe(2);
    expect(metadata.syncVersion).toBe(7);
    expect(metadata.lastPullAtByDomain.user_progress).toBe(1_000);
    expect(metadata.lastPullAtByDomain.user_lesson_stars).toBe(1_000);
    expect(metadata.lastPullAtByDomain.user_weak_queue).toBe(1_000);
    expect(metadata.lastPushAtByDomain.user_progress).toBe(2_000);
    expect(metadata.lastPushAtByDomain.user_daily_quest_days).toBe(2_000);
  });

  it("clears unscoped local weak-queue data before binding the first authenticated user", () => {
    const legacyWeakQueue: WeakPositionReview[] = [
      {
        positionId: "22222222-2222-4222-8222-222222222222",
        nextReviewAt: 1_000,
        intervalDays: 1,
        easeFactor: 1.7,
        attempts: 1,
        lastAccuracy: 40,
        fingerprintSlug: "legacy-browser-data",
        deletedAt: null,
        updatedAt: 1_000,
      },
    ];
    replaceWeakPositionQueue(legacyWeakQueue);
    window.localStorage.setItem(
      "yourline.progression.sync-meta.v1",
      JSON.stringify({
        version: 1,
        lastPullAt: 1_000,
        lastPushAt: 2_000,
        syncVersion: 7,
      }),
    );

    ensureLocalProgressionScope("user-a");

    expect(
      readWeakPositionQueue({ includeDeleted: true }).map((item) => item.positionId),
    ).toEqual([]);
    expect(window.localStorage.getItem("yourline.progression.active-user.v1")).toBe(
      "user-a",
    );
    expect(__testing__.readSyncMetadata().lastPullAt).toBeNull();

    const scopedWeakQueue: WeakPositionReview[] = [
      {
        positionId: "33333333-3333-4333-8333-333333333333",
        nextReviewAt: 2_000,
        intervalDays: 1,
        easeFactor: 1.7,
        attempts: 1,
        lastAccuracy: 45,
        fingerprintSlug: "scoped-user-data",
        deletedAt: null,
        updatedAt: 2_000,
      },
    ];
    replaceWeakPositionQueue(scopedWeakQueue);

    ensureLocalProgressionScope("user-a");

    expect(
      readWeakPositionQueue({ includeDeleted: true }).map((item) => item.positionId),
    ).toEqual(["33333333-3333-4333-8333-333333333333"]);
  });

  it("derives current lesson from canonical path order instead of latest updated lesson row", () => {
    const firstLaunchLesson = launchSequence[0];
    const secondLaunchLesson = launchSequence[1];
    const thirdLaunchLesson = launchSequence[2];

    expect(firstLaunchLesson).toBeDefined();
    expect(secondLaunchLesson).toBeDefined();
    expect(thirdLaunchLesson).toBeDefined();

    writeTrainingPathProgress({
      lessons: {
        [firstLaunchLesson?.lessonId ?? ""]: {
          lessonId: firstLaunchLesson?.lessonId ?? "",
          attempts: 1,
          bestAccuracy: 88,
          lastAccuracy: 88,
          bestStars: 3,
          updatedAt: 100,
        },
        [thirdLaunchLesson?.lessonId ?? ""]: {
          lessonId: thirdLaunchLesson?.lessonId ?? "",
          attempts: 1,
          bestAccuracy: 91,
          lastAccuracy: 91,
          bestStars: 3,
          updatedAt: 999_999,
        },
      },
    });

    const snapshot = __testing__.buildLocalSnapshot(Date.UTC(2026, 1, 21, 12, 0, 0));

    expect(snapshot.userProgress.currentUnitId).toBe(secondLaunchLesson?.unitId ?? null);
    expect(snapshot.userProgress.currentLessonId).toBe(secondLaunchLesson?.lessonId ?? null);
  });
});
