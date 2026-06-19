import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DailyQuestsPanel } from "@/components/daily-quests-panel";
import { toLocalDayKey } from "@/lib/daily-quests";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";

const DAY_MS = 86_400_000;
const mockUseDashboardTrainingData = vi.fn();

vi.mock("@/components/dashboard/training-data-provider", () => ({
  useDashboardTrainingData: () => mockUseDashboardTrainingData(),
}));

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
    setAccuracy: 82,
    completedPuzzles: 3,
    topCriticalCount: 1,
    focus: null,
    openingStats: [],
    ...overrides,
  };
}

describe("daily quests panel", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    mockUseDashboardTrainingData.mockReset();
  });

  it("renders the three real quest titles and live streak summary", () => {
    const now = Date.now();
    const yesterdayKey = toLocalDayKey(now - DAY_MS);
    mockUseDashboardTrainingData.mockReturnValue({
      sessions: [
        makeSession("lesson", now, {
          setId: "lesson:romantic-era-1",
          setAccuracy: 91,
        }),
        makeSession("cleanup", now + 2_000, {
          setId: "srs-review",
          setAccuracy: 72,
          completedPuzzles: 2,
        }),
      ],
      dailyQuestHistory: {
        days: {
          [yesterdayKey]: {
            dayKey: yesterdayKey,
            completedQuestIds: [
              "complete_any_training_session",
            ],
            allCompleted: true,
            updatedAt: now - DAY_MS,
          },
        },
      },
      srsCounts: { due: 0, queued: 0 },
      cloudProgressCounters: null,
      focus: null,
      isAuthenticated: true,
      authResolved: true,
      refreshedAt: now,
      refresh: () => undefined,
    });

    act(() => {
      root.render(<DailyQuestsPanel />);
    });

    expect(host.textContent).toContain("Complete 1 training session");
    expect(host.textContent).toContain("2-day streak active.");
  });

  it("shows start-streak copy when nothing is completed", () => {
    mockUseDashboardTrainingData.mockReturnValue({
      sessions: [],
      dailyQuestHistory: { days: {} },
      srsCounts: { due: 0, queued: 0 },
      cloudProgressCounters: null,
      focus: null,
      isAuthenticated: true,
      authResolved: true,
      refreshedAt: Date.now(),
      refresh: () => undefined,
    });

    act(() => {
      root.render(<DailyQuestsPanel />);
    });

    expect(host.textContent).toContain("Complete today's training session to start your streak.");
  });
});
