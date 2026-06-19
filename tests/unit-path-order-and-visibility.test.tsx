import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { UnitPathContainer } from "@/components/dashboard/unit-path";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";
import { writeTrainingPathProgress } from "@/lib/training-path-progress";
import { DASHBOARD_TRAINING_DATA_REFRESH_EVENT } from "@/lib/dashboard-data-events";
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

describe("unit path order and visibility", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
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
      configurable: true,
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
  });

  it("keeps launch units in canonical order and keeps completed unit path visible", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const initialSections = host.querySelectorAll<HTMLElement>("[data-unit-section]");
    expect(initialSections.length).toBe(TRAINING_PATH_LAUNCH_UNITS.length);
    expect(Array.from(initialSections).map((section) => section.dataset.unitSection)).toEqual(
      TRAINING_PATH_LAUNCH_UNITS.map((unit) => unit.id),
    );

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

    const sectionsAfterCompletion = host.querySelectorAll<HTMLElement>("[data-unit-section]");
    expect(Array.from(sectionsAfterCompletion).map((section) => section.dataset.unitSection)).toEqual(
      TRAINING_PATH_LAUNCH_UNITS.map((unit) => unit.id),
    );

    const firstUnitSection = host.querySelector<HTMLElement>(
      `[data-unit-section="${TRAINING_PATH_LAUNCH_UNITS[0].id}"]`,
    );
    expect(firstUnitSection).not.toBeNull();
    expect(firstUnitSection?.querySelectorAll('[data-path-lesson-node="true"]').length).toBeGreaterThan(
      0,
    );
  });
});
