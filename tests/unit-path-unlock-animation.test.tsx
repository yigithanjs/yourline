import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { UnitPathContainer } from "@/components/dashboard/unit-path";
import { DASHBOARD_TRAINING_DATA_REFRESH_EVENT } from "@/lib/dashboard-data-events";
import { writeTrainingPathProgress } from "@/lib/training-path-progress";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";
import { renderWithUiLocale } from "@/tests/helpers/render-with-ui-locale";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
  usePathname: () => "/dashboard",
}));

vi.mock("@/components/dashboard/training-data-provider", () => ({
  useDashboardTrainingData: () => ({
    sessions: [],
    dailyQuestHistory: { days: {} },
    cloudProgressCounters: null,
    focus: null,
    srsCounts: { due: 0, queued: 0 },
    isAuthenticated: true,
    authResolved: true,
    refreshedAt: Date.now(),
    refresh: () => undefined,
  }),
}));

describe("unit path unlock animation", () => {
  let host: HTMLDivElement;
  let root: Root;
  const firstLaunchLesson = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[0];
  const secondLaunchLesson = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[1];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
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
    Object.defineProperty(window, "scrollTo", {
      value: vi.fn(),
      writable: true,
    });
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    pushMock.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    vi.useRealTimers();
  });

  it("keeps newly unlocked lesson non-clickable until connector, shake, and flash phases complete", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });

    const secondLessonBefore = host.querySelector<HTMLButtonElement>(
      `button[title="${secondLaunchLesson?.title ?? ""}"]`,
    );
    expect(secondLessonBefore).not.toBeNull();
    expect(secondLessonBefore?.disabled).toBe(true);

    await act(async () => {
      writeTrainingPathProgress({
        lessons: {
          [firstLaunchLesson?.id ?? ""]: {
            lessonId: firstLaunchLesson?.id ?? "",
            attempts: 1,
            bestAccuracy: 90,
            lastAccuracy: 90,
            bestStars: 3,
            updatedAt: Date.now(),
          },
        },
      });
      window.dispatchEvent(new Event(DASHBOARD_TRAINING_DATA_REFRESH_EVENT));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(0);
      await Promise.resolve();
    });

    const connectorNode = host.querySelector<HTMLButtonElement>(
      'button[data-unlock-state="connector_unlocking"]',
    );
    expect(connectorNode).not.toBeNull();
    const unlockingLessonId = connectorNode?.dataset.lessonId;
    expect(unlockingLessonId).toBeTruthy();

    const secondLessonDuringConnector = host.querySelector<HTMLButtonElement>(
      `button[data-lesson-id="${unlockingLessonId}"]`,
    );
    expect(secondLessonDuringConnector?.disabled).toBe(true);
    expect(secondLessonDuringConnector?.dataset.unlockState).toBe("connector_unlocking");
    expect(secondLessonDuringConnector?.dataset.currentLesson).toBe("false");
    expect(host.querySelector("[data-current-pawn='true']")).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(1600);
      await Promise.resolve();
    });

    const secondLessonDuringNodeShake = host.querySelector<HTMLButtonElement>(
      `button[data-lesson-id="${unlockingLessonId}"]`,
    );
    expect(secondLessonDuringNodeShake?.disabled).toBe(true);
    expect(secondLessonDuringNodeShake?.dataset.unlockState).toBe("node_unlocking");
    expect(secondLessonDuringNodeShake?.dataset.currentLesson).toBe("false");
    expect(host.querySelector("[data-current-pawn='true']")).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(350);
      await Promise.resolve();
    });

    const secondLessonDuringFlash = host.querySelector<HTMLButtonElement>(
      `button[data-lesson-id="${unlockingLessonId}"]`,
    );
    expect(secondLessonDuringFlash?.disabled).toBe(true);
    expect(secondLessonDuringFlash?.dataset.unlockState).toBe("node_just_unlocked");
    expect(secondLessonDuringFlash?.dataset.currentLesson).toBe("false");
    expect(host.querySelector("[data-current-pawn='true']")).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(450);
      await Promise.resolve();
    });

    const secondLessonAfterUnlock = host.querySelector<HTMLButtonElement>(
      `button[data-lesson-id="${unlockingLessonId}"]`,
    );
    expect(secondLessonAfterUnlock?.disabled).toBe(false);
    expect(secondLessonAfterUnlock?.dataset.unlockState).toBe("available");
    expect(secondLessonAfterUnlock?.dataset.currentLesson).toBe("true");
    expect(host.querySelector("[data-current-pawn='true']")).not.toBeNull();
  });

  it("does not run unlock animation states on initial hydration", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const nodesWithAnimationState = host.querySelectorAll<HTMLElement>(
      '[data-unlock-state="connector_unlocking"], [data-unlock-state="node_unlocking"], [data-unlock-state="node_just_unlocked"]',
    );
    expect(nodesWithAnimationState.length).toBe(0);
  });
});
