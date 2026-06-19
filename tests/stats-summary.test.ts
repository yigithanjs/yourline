import { describe, expect, it } from "vitest";
import {
  getLatestSessionTimestamp,
  getSessionsThisWeekCount,
  getStatsSummary,
} from "@/lib/stats-summary";
import { toLocalDayKey } from "@/lib/daily-quests";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";

function makeSession(id: string, createdAt: number): TrainingSessionEntry {
  return {
    id,
    createdAt,
    mode: "set",
    setId: "lesson:romantic-era-1",
    setTitle: "Lesson",
    setAccuracy: 75,
    completedPuzzles: 8,
    topCriticalCount: 1,
    focus: null,
    openingStats: [],
  };
}

function weekKeyFromNow(now: number): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - start.getDay());
  return toLocalDayKey(start.getTime());
}

describe("stats summary", () => {
  it("returns safe defaults for empty input", () => {
    const summary = getStatsSummary({
      sessions: [],
      localSessionTotal: 0,
      dailyQuestHistory: { days: {} },
      cloudProgressCounters: null,
    });

    expect(summary.totalSessions).toBe(0);
    expect(summary.sessionsThisWeek).toBe(0);
    expect(summary.streakDays).toBe(0);
    expect(summary.streakSubtitle).toBe("Complete today's training session to start your streak.");
    expect(summary.latestSessionAt).toBeNull();
  });

  it("counts sessions in local week window", () => {
    const now = new Date("2026-02-19T12:00:00").getTime();
    const thisWeek = makeSession("this-week", new Date("2026-02-17T14:00:00").getTime());
    const oldWeek = makeSession("old-week", new Date("2026-02-14T23:59:59").getTime());

    expect(getSessionsThisWeekCount([thisWeek, oldWeek], now)).toBe(1);
  });

  it("returns latest session timestamp for unsorted sessions", () => {
    const a = makeSession("a", 100);
    const b = makeSession("b", 400);
    const c = makeSession("c", 250);
    expect(getLatestSessionTimestamp([a, b, c])).toBe(400);
  });

  it("prefers local lifetime counter when cloud counters are unavailable", () => {
    const now = new Date("2026-02-19T12:00:00").getTime();
    const sessions = [
      makeSession("a", new Date("2026-02-18T09:00:00").getTime()),
      makeSession("b", new Date("2026-02-10T09:00:00").getTime()),
    ];

    const summary = getStatsSummary(
      {
        sessions,
        localSessionTotal: 42,
        dailyQuestHistory: { days: {} },
        cloudProgressCounters: null,
      },
      now,
    );

    expect(summary.totalSessions).toBe(42);
  });

  it("uses the higher total between local lifetime and cloud counters", () => {
    const now = new Date("2026-02-19T12:00:00").getTime();
    const sessions = [
      makeSession("a", new Date("2026-02-18T09:00:00").getTime()),
      makeSession("b", new Date("2026-02-10T09:00:00").getTime()),
    ];

    const summary = getStatsSummary(
      {
        sessions,
        localSessionTotal: 21,
        dailyQuestHistory: { days: {} },
        cloudProgressCounters: {
          totalSessions: 20,
          sessionsThisWeek: 1,
          sessionsWeekKey: weekKeyFromNow(now),
        },
      },
      now,
    );

    expect(summary.totalSessions).toBe(21);
  });

  it("uses max weekly sessions only when cloud and local week keys match", () => {
    const now = new Date("2026-03-03T12:00:00").getTime();
    const sessions = [makeSession("a", new Date("2026-03-02T09:00:00").getTime())];

    const sameWeek = getStatsSummary(
      {
        sessions,
        localSessionTotal: 1,
        dailyQuestHistory: { days: {} },
        cloudProgressCounters: {
          totalSessions: 1,
          sessionsThisWeek: 5,
          sessionsWeekKey: weekKeyFromNow(now),
        },
      },
      now,
    );
    expect(sameWeek.sessionsThisWeek).toBe(5);

    const previousWeekKey = toLocalDayKey(new Date("2026-02-22T00:00:00").getTime());
    const olderWeek = getStatsSummary(
      {
        sessions,
        localSessionTotal: 1,
        dailyQuestHistory: { days: {} },
        cloudProgressCounters: {
          totalSessions: 1,
          sessionsThisWeek: 5,
          sessionsWeekKey: previousWeekKey,
        },
      },
      now,
    );
    expect(olderWeek.sessionsThisWeek).toBe(1);
  });

  it("derives streak from daily quest history when today is incomplete", () => {
    const now = new Date("2026-02-19T12:00:00").getTime();
    const yesterdayKey = toLocalDayKey(new Date("2026-02-18T12:00:00").getTime());
    const summary = getStatsSummary(
      {
        sessions: [],
        localSessionTotal: 0,
        dailyQuestHistory: {
          days: {
            [yesterdayKey]: {
              dayKey: yesterdayKey,
              completedQuestIds: [
                "complete_any_training_session",
              ],
              allCompleted: true,
              updatedAt: now,
            },
          },
        },
        cloudProgressCounters: null,
      },
      now,
    );

    expect(summary.streakDays).toBe(1);
    expect(summary.streakSubtitle).toBe("Complete today's training session to keep your 1-day streak.");
  });
});
