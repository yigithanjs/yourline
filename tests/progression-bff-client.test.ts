import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchCloudSnapshot,
  pushMergedSnapshotToCloud,
} from "@/lib/progression-cloud-sync-transport";

afterEach(() => vi.unstubAllGlobals());

describe("progression BFF client", () => {
  it("pulls through the same-origin BFF", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        snapshot: { dailyQuestDays: [], lessonStars: [], progress: null, weakQueue: [] },
        successfulDomains: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchCloudSnapshot({
      sinceByDomain: {
        user_daily_quest_days: null,
        user_lesson_stars: null,
        user_progress: "2026-09-01T00:00:00.000Z",
        user_weak_queue: null,
      },
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/progression/snapshot?user_progress=2026-09-01T00%3A00%3A00.000Z",
    );
  });

  it("pushes snapshots without transporting a browser-supplied user ID", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ affectedRows: 0, changedDomains: [], successfulDomains: [] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await pushMergedSnapshotToCloud(
      {
        diagnostics: { conflictDomains: [], conflictRows: 0 },
        mergedDailyQuestHistory: { days: {} },
        mergedProgress: {
          currentLessonId: null,
          currentUnitId: null,
          sessionsThisWeek: 0,
          sessionsWeekKey: "2026-08-31",
          streakAnchorDate: null,
          streakDays: 0,
          totalSessions: 0,
          updatedAt: 0,
        },
        mergedTrainingPathProgress: { lessons: {} },
        mergedWeakQueue: ["pgn-training:32:local", "10000000-0000-4000-8000-000000000001"].map(
          (positionId) => ({ positionId, intervalDays: 1, attempts: 1, easeFactor: 1.5,
            updatedAt: 1, deletedAt: null, nextReviewAt: 1, lastAccuracy: 55 }),
        ),
      },
      { forceFull: true, sincePushAtByDomain: {
        user_daily_quest_days: null,
        user_lesson_stars: null,
        user_progress: null,
        user_weak_queue: null,
      } },
    );

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/api/progression/snapshot");
    expect(init.method).toBe("PUT");
    expect(init.credentials).toBe("same-origin");
    expect(JSON.parse(String(init.body)).snapshot.weakQueue).toEqual([
      expect.objectContaining({ positionId: "10000000-0000-4000-8000-000000000001" }),
    ]);
    expect(String(init.body)).not.toContain("userId");
  });
});
