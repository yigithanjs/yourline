import { describe, expect, it, vi } from "vitest";

import type { ProgressionPushRequest } from "@/lib/api/contracts/progression";
import type { ProgressionRepository } from "@/lib/server/progression/repository";
import {
  loadProgressionSnapshot,
  pushProgressionSnapshot,
} from "@/lib/server/progression/service";

const userId = "11111111-1111-4111-8111-111111111111";
const cursors = {
  user_daily_quest_days: null,
  user_lesson_stars: null,
  user_progress: null,
  user_weak_queue: null,
};

function repositoryMock(): ProgressionRepository {
  return {
    loadDailyQuestDays: vi.fn().mockResolvedValue([]),
    loadLessonStars: vi.fn().mockResolvedValue([]),
    loadProgress: vi.fn().mockResolvedValue(null),
    loadWeakQueue: vi.fn().mockResolvedValue([]),
    upsertDailyQuestDays: vi.fn().mockResolvedValue(0),
    upsertLessonStars: vi.fn().mockResolvedValue(0),
    upsertProgress: vi.fn().mockResolvedValue(0),
    upsertWeakQueue: vi.fn().mockResolvedValue(0),
  };
}

describe("progression BFF service", () => {
  it("returns successful domains when one pull independently fails", async () => {
    const repository = repositoryMock();
    vi.mocked(repository.loadProgress).mockRejectedValue(new Error("database unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await loadProgressionSnapshot(repository, userId, {
      sinceByDomain: cursors,
    });

    expect(result.snapshot.progress).toBeNull();
    expect(result.successfulDomains).toEqual([
      "user_lesson_stars",
      "user_weak_queue",
      "user_daily_quest_days",
    ]);
    expect(repository.loadLessonStars).toHaveBeenCalledWith(userId, null);
  });

  it("filters delta rows and preserves partial push success", async () => {
    const repository = repositoryMock();
    vi.mocked(repository.upsertProgress).mockResolvedValue(1);
    vi.mocked(repository.upsertLessonStars).mockImplementation(async (_user, rows) => rows.length);
    vi.mocked(repository.upsertWeakQueue).mockImplementation(async (_user, rows) => rows.length);
    vi.mocked(repository.upsertDailyQuestDays).mockRejectedValue(new Error("write failed"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const request: ProgressionPushRequest = {
      options: {
        forceFull: false,
        sincePushAtByDomain: {
          user_daily_quest_days: 50_000,
          user_lesson_stars: 50_000,
          user_progress: 50_000,
          user_weak_queue: 50_000,
        },
      },
      snapshot: {
        progress: {
          currentLessonId: null,
          currentUnitId: null,
          sessionsThisWeek: 1,
          sessionsWeekKey: "2026-08-31",
          streakAnchorDate: null,
          streakDays: 0,
          totalSessions: 1,
          updatedAt: 60_000,
        },
        lessonStars: [
          { attempts: 1, bestAccuracy: 50, bestStars: 1, lastAccuracy: 50, lessonId: "old", updatedAt: 30_000 },
          { attempts: 1, bestAccuracy: 90, bestStars: 3, lastAccuracy: 90, lessonId: "new", updatedAt: 60_000 },
        ],
        weakQueue: [
          {
            attempts: 1,
            deletedAt: null,
            easeFactor: 1.7,
            fingerprintSlug: null,
            intervalDays: 1,
            lastAccuracy: 70,
            nextReviewAt: 70_000,
            positionId: "22222222-2222-4222-8222-222222222222",
            updatedAt: 60_000,
          },
        ],
        dailyQuestDays: [
          {
            allCompleted: true,
            completedQuestIds: ["complete_any_training_session"],
            dayKey: "2026-09-01",
            updatedAt: 60_000,
          },
        ],
      },
    };

    const result = await pushProgressionSnapshot(repository, userId, request);

    expect(result).toEqual({
      affectedRows: 3,
      changedDomains: ["user_progress", "user_lesson_stars", "user_weak_queue"],
      successfulDomains: ["user_progress", "user_lesson_stars", "user_weak_queue"],
    });
    expect(repository.upsertLessonStars).toHaveBeenCalledWith(
      userId,
      [expect.objectContaining({ lessonId: "new" })],
    );
    expect(repository.upsertDailyQuestDays).toHaveBeenCalledWith(userId, request.snapshot.dailyQuestDays);

    const next = repositoryMock();
    request.options.domains = ["user_weak_queue"];
    const partial = await pushProgressionSnapshot(next, userId, request);
    expect(partial.successfulDomains).toEqual(["user_weak_queue"]);
    expect(next.upsertProgress).not.toHaveBeenCalled();
    expect(next.upsertDailyQuestDays).not.toHaveBeenCalled();
    expect(next.upsertLessonStars).not.toHaveBeenCalled();
  });
});
