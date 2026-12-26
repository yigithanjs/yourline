import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StatsCoreCard } from "@/components/dashboard/stats-core-card";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";

const mockUseDashboardTrainingData = vi.fn();
const mockReadWeakPositionQueue = vi.fn(() => []);

vi.mock("@/components/dashboard/training-data-provider", () => ({
  useDashboardTrainingData: () => mockUseDashboardTrainingData(),
}));

vi.mock("@/lib/training-spaced-repetition", () => ({
  readWeakPositionQueue: () => mockReadWeakPositionQueue(),
}));

function makeSession(id: string, createdAt: number): TrainingSessionEntry {
  return {
    id,
    createdAt,
    mode: "set",
    setId: "lesson:romantic-era-1",
    setTitle: "Lesson",
    setAccuracy: 80,
    completedPuzzles: 8,
    topCriticalCount: 1,
    focus: null,
    openingStats: [],
  };
}

describe("stats core card", () => {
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
    mockReadWeakPositionQueue.mockReset();
    mockReadWeakPositionQueue.mockReturnValue([]);
  });

  it("shows Review Lab primary workspace cards and pack actions", async () => {
    mockUseDashboardTrainingData.mockReturnValue({
      sessions: [makeSession("a", Date.now())],
      localSessionTotal: 1,
      dailyQuestHistory: { days: {} },
      srsCounts: {
        activeDue: 2,
        activeTotal: 12,
        fixedDue: 1,
        fixedTotal: 7,
        due: 2,
        queued: 12,
      },
      cloudProgressCounters: null,
      refreshedAt: Date.now(),
      refresh: () => undefined,
    });

    await act(async () => {
      root.render(<StatsCoreCard />);
    });

    expect(host.textContent).toContain("Active Weaknesses");
    expect(host.textContent).toContain("Fixed Weaknesses");
    expect(host.textContent).toContain("Choose your session");
    expect(host.textContent).toContain("Quick Repair");
    expect(host.textContent).toContain("Balanced Repair");
    expect(host.textContent).toContain("Deep Repair");
    expect(host.textContent).toContain("Spaced repetition");
    expect(host.querySelector('a[href*="limit=1&"]')?.textContent).toContain("Review one position");
    expect(host.querySelector("details summary")?.textContent).toContain("Review history");
    expect(host.textContent).toContain("3 positions");
    expect(host.textContent).toContain("6 positions");
    expect(host.textContent).toContain("10 positions");
  });

  it("shows side metrics in low-emphasis rail", async () => {
    mockUseDashboardTrainingData.mockReturnValue({
      sessions: [makeSession("a", Date.now())],
      localSessionTotal: 1,
      dailyQuestHistory: { days: {} },
      srsCounts: {
        activeDue: 0,
        activeTotal: 0,
        fixedDue: 0,
        fixedTotal: 0,
        due: 0,
        queued: 0,
      },
      cloudProgressCounters: null,
      refreshedAt: Date.now(),
      refresh: () => undefined,
    });

    await act(async () => {
      root.render(<StatsCoreCard />);
    });

    expect(host.querySelectorAll('a[href*="review-due"]')).toHaveLength(0);
    expect(host.textContent).toContain("caught up");
    expect(host.textContent).toContain("Total sessions");
    expect(host.textContent).toContain("Daily streak");
    expect(host.textContent).toContain("Spaced repetition");
  });
});
