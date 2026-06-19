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

describe("unit path unlock icons and audio", () => {
  let host: HTMLDivElement;
  let root: Root;
  let oscillatorStartMock: ReturnType<typeof vi.fn>;
  let oscillatorStopMock: ReturnType<typeof vi.fn>;
  let createOscillatorMock: ReturnType<typeof vi.fn>;
  let createGainMock: ReturnType<typeof vi.fn>;
  let audioContextCtorMock: ReturnType<typeof vi.fn>;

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

    oscillatorStartMock = vi.fn();
    oscillatorStopMock = vi.fn();
    createOscillatorMock = vi.fn(() => ({
      type: "sine",
      frequency: { value: 0 },
      connect: vi.fn(),
      start: oscillatorStartMock,
      stop: oscillatorStopMock,
    }));
    createGainMock = vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }));

    audioContextCtorMock = vi.fn(function AudioContextMock() {
      return {
        state: "running",
        currentTime: 0,
        destination: {},
        createOscillator: createOscillatorMock,
        createGain: createGainMock,
        resume: vi.fn(() => Promise.resolve()),
        close: vi.fn(() => Promise.resolve()),
      };
    });

    Object.defineProperty(window, "AudioContext", {
      value: audioContextCtorMock,
      writable: true,
    });
    Object.defineProperty(window.navigator, "userActivation", {
      value: { hasBeenActive: true },
      configurable: true,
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
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("runs unlock icon states and plays both unit and lesson unlock sounds", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });

    const unitOneProgress = Object.fromEntries(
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
        lessons: unitOneProgress,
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

    const unlockedLessonNode = host.querySelector<HTMLButtonElement>(
      `button[data-lesson-id="${unlockingLessonId}"]`,
    );
    expect(unlockedLessonNode?.dataset.unlockState).toBe("connector_unlocking");
    expect(audioContextCtorMock).toHaveBeenCalledTimes(1);
    expect(createOscillatorMock.mock.calls.length).toBeGreaterThan(0);

    await act(async () => {
      vi.advanceTimersByTime(1600);
      await Promise.resolve();
    });
    expect(unlockedLessonNode?.dataset.unlockState).toBe("node_unlocking");
    expect(createOscillatorMock.mock.calls.length).toBeGreaterThan(2);

    await act(async () => {
      vi.advanceTimersByTime(350);
      await Promise.resolve();
    });
    expect(unlockedLessonNode?.dataset.unlockState).toBe("node_just_unlocked");

    await act(async () => {
      vi.advanceTimersByTime(450);
      await Promise.resolve();
    });
    expect(unlockedLessonNode?.dataset.unlockState).toBe("available");
    expect(oscillatorStartMock).toHaveBeenCalled();
    expect(oscillatorStopMock).toHaveBeenCalled();
  });
});
