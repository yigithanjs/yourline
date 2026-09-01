import { describe, expect, it } from "vitest";

import {
  parseProgressionPushRequest,
  parseProgressionSnapshotQuery,
} from "@/lib/server/progression/validation";

const cursors = {
  user_daily_quest_days: null,
  user_lesson_stars: null,
  user_progress: null,
  user_weak_queue: null,
};

function validPushRequest() {
  return {
    options: { forceFull: false, sincePushAtByDomain: cursors },
    snapshot: {
      dailyQuestDays: [],
      lessonStars: [],
      progress: {
        currentLessonId: null,
        currentUnitId: null,
        sessionsThisWeek: 0,
        sessionsWeekKey: "2026-08-31",
        streakAnchorDate: null,
        streakDays: 0,
        totalSessions: 0,
        updatedAt: 0,
      },
      weakQueue: [],
    },
  };
}

describe("progression BFF validation", () => {
  it("normalizes valid pull cursors", () => {
    const result = parseProgressionSnapshotQuery(
      new URL(
        "https://www.yourline.app/api/progression/snapshot?user_progress=2026-09-01T10:00:00%2B03:00",
      ),
    );

    expect(result?.sinceByDomain.user_progress).toBe("2026-09-01T07:00:00.000Z");
    expect(result?.sinceByDomain.user_lesson_stars).toBeNull();
  });

  it("rejects an invalid pull cursor", () => {
    expect(
      parseProgressionSnapshotQuery(
        new URL(
          "https://www.yourline.app/api/progression/snapshot?user_progress=not-a-date",
        ),
      ),
    ).toBeNull();
  });

  it("accepts the zero timestamp used by a brand-new local profile", () => {
    expect(parseProgressionPushRequest(validPushRequest())).toEqual(validPushRequest());
  });

  it("rejects malformed and oversized snapshots", () => {
    expect(
      parseProgressionPushRequest({
        ...validPushRequest(),
        snapshot: { ...validPushRequest().snapshot, weakQueue: [{ positionId: "not-a-uuid" }] },
      }),
    ).toBeNull();

    expect(
      parseProgressionPushRequest({
        ...validPushRequest(),
        snapshot: {
          ...validPushRequest().snapshot,
          lessonStars: Array.from({ length: 1_001 }, () => ({})),
        },
      }),
    ).toBeNull();
  });
});
