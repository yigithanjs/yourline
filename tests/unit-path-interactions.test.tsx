import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { UnitPathContainer } from "@/components/dashboard/unit-path";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";
import { renderWithUiLocale } from "@/tests/helpers/render-with-ui-locale";

const pushMock = vi.fn();
const scrollToMock = vi.fn();
let isAuthenticatedMock = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
  usePathname: () => "/dashboard",
}));

vi.mock("@/components/dashboard/training-data-provider", () => ({
  useDashboardTrainingData: () => ({
    authResolved: true,
    isAuthenticated: isAuthenticatedMock,
    sessions: [],
    dailyQuestHistory: { days: {} },
    cloudProgressCounters: null,
    focus: null,
    srsCounts: { due: 0, queued: 0 },
    refreshedAt: Date.now(),
    refresh: () => undefined,
  }),
}));

describe("unit path interactions", () => {
  let host: HTMLDivElement;
  let root: Root;
  const firstLaunchLesson = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[0];
  const firstLaunchLessonTitle = TRAINING_PATH_LAUNCH_UNITS[0]?.lessons[0]?.title ?? "";

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    pushMock.mockReset();
    scrollToMock.mockReset();
    isAuthenticatedMock = true;
    Object.defineProperty(window, "scrollTo", {
      value: scrollToMock,
      writable: true,
    });
    Object.defineProperty(window, "innerHeight", {
      value: 500,
      writable: true,
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
  });

  it("opens preview on lesson click, keeps it on preview click, and closes on blank area click", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const lessonNode = host.querySelector<HTMLButtonElement>(
      `button[title="${firstLaunchLessonTitle}"]`,
    );
    expect(lessonNode).not.toBeNull();

    await act(async () => {
      lessonNode?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    const openedPreview = host.querySelector<HTMLElement>('[data-path-lesson-preview="true"]');
    expect(openedPreview).not.toBeNull();

    await act(async () => {
      openedPreview?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await Promise.resolve();
    });

    const previewAfterInsideClick = host.querySelector<HTMLElement>(
      '[data-path-lesson-preview="true"]',
    );
    expect(previewAfterInsideClick).not.toBeNull();

    const pathContainer = host.querySelector<HTMLElement>('[data-path-container="true"]');
    expect(pathContainer).not.toBeNull();

    await act(async () => {
      pathContainer?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await Promise.resolve();
    });

    const previewAfterBlankClick = host.querySelector<HTMLElement>(
      '[data-path-lesson-preview="true"]',
    );
    expect(previewAfterBlankClick).toBeNull();
  });

  it("keeps launch units in fixed order and renders lesson paths for each launch unit", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const sections = host.querySelectorAll<HTMLElement>("[data-unit-section]");
    expect(sections.length).toBe(TRAINING_PATH_LAUNCH_UNITS.length);

    const orderedIds = Array.from(sections).map((section) => section.dataset.unitSection);
    expect(orderedIds).toEqual(TRAINING_PATH_LAUNCH_UNITS.map((unit) => unit.id));

    for (const unit of TRAINING_PATH_LAUNCH_UNITS) {
      const section = host.querySelector<HTMLElement>(`[data-unit-section="${unit.id}"]`);
      expect(section).not.toBeNull();
      expect(section?.querySelector('[data-path-lesson-node="true"]')).not.toBeNull();
      expect(section?.querySelector(".mt-6")).not.toBeNull();
    }
  });

  it("expands and collapses unit details from the chevron toggle", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const toggles = host.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="Expand unit details"]',
    );
    expect(toggles.length).toBeGreaterThan(0);
    expect(toggles[0]?.getAttribute("aria-expanded")).toBe("false");

    await act(async () => {
      toggles[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    const collapseToggle = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Collapse unit details"]',
    );
    expect(collapseToggle).not.toBeNull();
    expect(collapseToggle?.getAttribute("aria-expanded")).toBe("true");

    await act(async () => {
      collapseToggle?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    const collapseAfterClick = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Collapse unit details"]',
    );
    expect(collapseAfterClick).toBeNull();
  });

  it("scrolls when preview opens near viewport bottom edge", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const lessonNode = host.querySelector<HTMLButtonElement>(
      `button[title="${firstLaunchLessonTitle}"]`,
    );
    expect(lessonNode).not.toBeNull();

    const original = HTMLElement.prototype.getBoundingClientRect;
    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.dataset.pathLessonPreview === "true") {
        return {
          x: 0,
          y: 440,
          width: 320,
          height: 260,
          top: 440,
          right: 320,
          bottom: 700,
          left: 0,
          toJSON() {
            return {};
          },
        };
      }
      return original.call(this);
    });

    await act(async () => {
      lessonNode?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80));
    });

    expect(scrollToMock).toHaveBeenCalled();

    rectSpy.mockRestore();
  });

  it("routes guest lesson starts through the real lesson gate", async () => {
    isAuthenticatedMock = false;

    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const lessonNode = host.querySelector<HTMLButtonElement>(
      `button[title="${firstLaunchLessonTitle}"]`,
    );
    expect(lessonNode).not.toBeNull();

    await act(async () => {
      lessonNode?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    const previewStartButton = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
      (button) => button.textContent?.trim() === "Start",
    );
    expect(previewStartButton).not.toBeNull();

    await act(async () => {
      previewStartButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
    });

    expect(pushMock).toHaveBeenCalledWith(`/train/lesson/${firstLaunchLesson.id}`);
  });
});
