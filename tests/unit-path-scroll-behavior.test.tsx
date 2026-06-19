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
const scrollToMock = vi.fn();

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

describe("unit path scroll behavior", () => {
  let host: HTMLDivElement;
  let root: Root;
  const firstLaunchLessonId = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[0]?.id ?? "";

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
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    pushMock.mockReset();
    scrollToMock.mockReset();

    Object.defineProperty(window, "scrollTo", {
      value: scrollToMock,
      writable: true,
    });
    Object.defineProperty(window, "innerHeight", {
      value: 500,
      writable: true,
    });

    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback: FrameRequestCallback) => {
      return window.setTimeout(() => callback(0), 0);
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id: number) => {
      window.clearTimeout(id);
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("scrolls to the next unit section when a unit completes and next section is off-screen", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });

    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
      return {
        x: 0,
        y: 700,
        width: 300,
        height: 200,
        top: 700,
        right: 300,
        bottom: 900,
        left: 0,
        toJSON() {
          return {};
        },
      };
    });

    const firstUnitLessonProgress = Object.fromEntries(
      TRAINING_PATH_LAUNCH_UNITS[0].lessons.map((lesson) => [
        lesson.id,
        {
          lessonId: lesson.id,
          attempts: 1,
          bestAccuracy: 90,
          lastAccuracy: 90,
          bestStars: 3 as const,
          updatedAt: Date.now(),
        },
      ]),
    );

    await act(async () => {
      writeTrainingPathProgress({
        lessons: firstUnitLessonProgress,
      });
      window.dispatchEvent(new Event(DASHBOARD_TRAINING_DATA_REFRESH_EVENT));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(0);
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(150);
      await Promise.resolve();
    });

    expect(scrollToMock).toHaveBeenCalled();
    rectSpy.mockRestore();
  });

  it("scrolls to a newly unlocked lesson if the node is outside viewport", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });

    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
      return {
        x: 0,
        y: 650,
        width: 300,
        height: 180,
        top: 650,
        right: 300,
        bottom: 830,
        left: 0,
        toJSON() {
          return {};
        },
      };
    });

    await act(async () => {
      writeTrainingPathProgress({
        lessons: {
          [firstLaunchLessonId]: {
            lessonId: firstLaunchLessonId,
            attempts: 1,
            bestAccuracy: 91,
            lastAccuracy: 91,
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

    await act(async () => {
      vi.advanceTimersByTime(230);
      await Promise.resolve();
    });

    expect(scrollToMock).toHaveBeenCalled();
    rectSpy.mockRestore();
  });

  it("shows jump-to-current button when current lesson is off-screen and scrolls on click", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });

    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.dataset.lessonId === firstLaunchLessonId) {
        return {
          x: 0,
          y: -280,
          width: 100,
          height: 100,
          top: -280,
          right: 100,
          bottom: -180,
          left: 0,
          toJSON() {
            return {};
          },
        };
      }
      return {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        top: 0,
        right: 100,
        bottom: 100,
        left: 0,
        toJSON() {
          return {};
        },
      };
    });

    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });

    const jumpButtonByLabel = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((node) =>
      node.textContent?.includes("Jump to current lesson"),
    );
    expect(jumpButtonByLabel).toBeDefined();

    await act(async () => {
      jumpButtonByLabel?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    expect(scrollToMock).toHaveBeenCalled();
    rectSpy.mockRestore();
  });
});
