import { describe, expect, it } from "vitest";
import {
  getCompletedQuestIdsForSession,
  getDailyQuestSummary,
  getQuestStreakDays,
  toLocalDayKey,
  type DailyQuestHistoryLike,
} from "@/lib/daily-quests";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";

function makeSession(
  id: string,
  createdAt: number,
  overrides: Partial<TrainingSessionEntry> = {},
): TrainingSessionEntry {
  return {
    id,
    createdAt,
    mode: "set",
    setId: "lesson:romantic-era-1",
    setTitle: "Lesson",
    setAccuracy: 75,
    completedPuzzles: 3,
    topCriticalCount: 1,
    focus: null,
    openingStats: [],
    ...overrides,
  };
}

function makeCompletedHistoryDay(dayKey: string): DailyQuestHistoryLike {
  return {
    days: {
      [dayKey]: {
        allCompleted: true,
        completedQuestIds: [
          "complete_any_training_session",
        ],
      },
    },
  };
}

describe("daily quests", () => {
  it("returns zero progress for all quests on empty sessions", () => {
    const now = new Date("2026-02-20T14:00:00").getTime();
    const summary = getDailyQuestSummary({
      sessions: [],
      history: { days: {} },
      now,
    });

    expect(summary.quests).toHaveLength(1);
    expect(summary.quests.every((quest) => quest.current === 0)).toBe(true);
    expect(summary.quests.map((quest) => quest.title)).toEqual([
      "Complete 1 training session",
    ]);
    expect(summary.allCompletedToday).toBe(false);
    expect(summary.streakDays).toBe(0);
  });

  it("counts any completed training session for the session quest", () => {
    const now = new Date("2026-02-20T14:00:00").getTime();
    const sessions = [makeSession("lesson", now, { setId: "lesson:romantic-era-1" })];
    const summary = getDailyQuestSummary({
      sessions,
      history: { days: {} },
      now,
    });

    const sessionQuest = summary.quests.find((quest) => quest.id === "complete_any_training_session");
    expect(sessionQuest?.current).toBe(1);
    expect(sessionQuest?.completed).toBe(true);
  });

  it("counts cleanup/review sessions as daily quest progress", () => {
    const now = new Date("2026-02-20T14:00:00").getTime();
    const qualifying = makeSession("cleanup-ok", now, {
      setId: "srs-review",
      completedPuzzles: 1,
    });

    expect(getCompletedQuestIdsForSession(qualifying)).toEqual([
      "complete_any_training_session",
    ]);
  });

  it("completes the single daily quest from any qualifying session source", () => {
    const now = new Date("2026-02-20T14:00:00").getTime();
    const sessions = [
      makeSession("combo", now, {
        setId: "lesson:romantic-era-1",
        setAccuracy: 92,
      }),
      makeSession("cleanup", now, {
        setId: "srs-review",
        setAccuracy: 88,
      }),
    ];

    const summary = getDailyQuestSummary({
      sessions,
      history: { days: {} },
      now,
    });

    expect(summary.allCompletedToday).toBe(true);
    expect(summary.quests.every((quest) => quest.completed)).toBe(true);
  });

  it("uses carry-yesterday streak behavior when today is incomplete", () => {
    const now = new Date("2026-02-20T14:00:00").getTime();
    const yesterdayKey = toLocalDayKey(new Date("2026-02-19T14:00:00").getTime());
    const history = makeCompletedHistoryDay(yesterdayKey);

    const streak = getQuestStreakDays({
      todayAllCompleted: false,
      history,
      now,
    });
    expect(streak).toBe(1);
  });

  it("increments streak when today and yesterday are both complete", () => {
    const now = new Date("2026-02-20T14:00:00").getTime();
    const yesterdayKey = toLocalDayKey(new Date("2026-02-19T14:00:00").getTime());
    const history = makeCompletedHistoryDay(yesterdayKey);

    const streak = getQuestStreakDays({
      todayAllCompleted: true,
      history,
      now,
    });
    expect(streak).toBe(2);
  });

  it("breaks streak on missed day", () => {
    const now = new Date("2026-02-20T14:00:00").getTime();
    const yesterdayKey = toLocalDayKey(new Date("2026-02-19T14:00:00").getTime());
    const threeDaysAgoKey = toLocalDayKey(new Date("2026-02-17T14:00:00").getTime());
    const history: DailyQuestHistoryLike = {
      days: {
        [yesterdayKey]: {
          allCompleted: true,
          completedQuestIds: [
            "complete_any_training_session",
          ],
        },
        [threeDaysAgoKey]: {
          allCompleted: true,
          completedQuestIds: [
            "complete_any_training_session",
          ],
        },
      },
    };

    const streak = getQuestStreakDays({
      todayAllCompleted: false,
      history,
      now,
    });
    expect(streak).toBe(1);
  });
});
