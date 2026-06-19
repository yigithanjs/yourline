import { describe, expect, it } from "vitest";
import {
  clearDailyQuestHistory,
  readDailyQuestHistory,
  recordDailyQuestSession,
  writeDailyQuestHistory,
  type DailyQuestHistory,
} from "@/lib/daily-quest-history-storage";
import { toLocalDayKey } from "@/lib/daily-quests";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";

const DAY_MS = 86_400_000;

function hasWritableStorage(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  try {
    window.localStorage.setItem("__dq_test__", "1");
    window.localStorage.removeItem("__dq_test__");
    return true;
  } catch {
    return false;
  }
}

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

describe("daily quest history storage", () => {
  it("records quest IDs without duplicates for repeated session updates", () => {
    if (!hasWritableStorage()) {
      expect(readDailyQuestHistory().days).toEqual({});
      return;
    }
    clearDailyQuestHistory();
    const now = new Date("2026-02-20T10:00:00").getTime();
    const lessonHighAccuracy = makeSession("a", now, {
      setId: "lesson:romantic-era-1",
      setAccuracy: 90,
    });

    recordDailyQuestSession(lessonHighAccuracy);
    recordDailyQuestSession(lessonHighAccuracy);

    const history = readDailyQuestHistory();
    const todayKey = toLocalDayKey(now);
    const today = history.days[todayKey];

    expect(today).toBeDefined();
    expect(today?.completedQuestIds).toEqual([
      "complete_any_training_session",
    ]);
    expect(today?.allCompleted).toBe(true);
  });

  it("marks day as complete after one training session is recorded", () => {
    if (!hasWritableStorage()) {
      expect(readDailyQuestHistory().days).toEqual({});
      return;
    }
    clearDailyQuestHistory();
    const now = new Date("2026-02-20T10:00:00").getTime();
    recordDailyQuestSession(makeSession("lesson", now, {
      setId: "lesson:romantic-era-1",
      setAccuracy: 85,
    }));

    const history = readDailyQuestHistory();
    const today = history.days[toLocalDayKey(now)];
    expect(today?.allCompleted).toBe(true);
    expect(today?.completedQuestIds).toEqual([
      "complete_any_training_session",
    ]);
  });

  it("migrates legacy quest IDs into the mode-neutral quest IDs", () => {
    if (!hasWritableStorage()) {
      expect(readDailyQuestHistory().days).toEqual({});
      return;
    }
    clearDailyQuestHistory();
    const now = new Date("2026-02-20T10:00:00").getTime();
    const dayKey = toLocalDayKey(now);
    window.localStorage.setItem(
      "yourline.dailyQuestHistory.v1",
      JSON.stringify({
        days: {
          [dayKey]: {
            dayKey,
            completedQuestIds: [
              "complete_training_path_lesson",
              "finish_session_80_accuracy",
            ],
            allCompleted: true,
            updatedAt: now,
          },
        },
      }),
    );

    const history = readDailyQuestHistory();
    const today = history.days[dayKey];
    expect(today?.completedQuestIds).toEqual([
      "complete_any_training_session",
    ]);
    expect(today?.allCompleted).toBe(true);
  });

  it("prunes days older than retention window while preserving recent data", () => {
    if (!hasWritableStorage()) {
      expect(readDailyQuestHistory().days).toEqual({});
      return;
    }
    clearDailyQuestHistory();
    const now = Date.now();
    const entries: Record<string, DailyQuestHistory["days"][string]> = {};
    for (let i = 0; i < 400; i += 1) {
      const timestamp = now - i * DAY_MS;
      const dayKey = toLocalDayKey(timestamp);
      entries[dayKey] = {
        dayKey,
        completedQuestIds: [
          "complete_any_training_session",
        ],
        allCompleted: true,
        updatedAt: timestamp,
      };
    }

    writeDailyQuestHistory({ days: entries });
    const stored = readDailyQuestHistory();
    const keys = Object.keys(stored.days);

    expect(keys.length).toBeLessThanOrEqual(365);
    const oldKey = toLocalDayKey(now - 399 * DAY_MS);
    const recentKey = toLocalDayKey(now - 1 * DAY_MS);
    expect(stored.days[oldKey]).toBeUndefined();
    expect(stored.days[recentKey]).toBeDefined();
  });
});
