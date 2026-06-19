import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shouldPlayAccuracyTick } from "@/components/quick-play/lesson-complete-celebration";
import { LessonCompleteCelebration } from "@/components/quick-play/lesson-complete-celebration";

const originalConsoleError = console.error.bind(console);

describe("lesson complete celebration tick audio", () => {
  it("does not tick for zero target accuracy", () => {
    expect(
      shouldPlayAccuracyTick({
        targetAccuracy: 0,
        previousAccuracy: 0,
        nextAccuracy: 1,
      }),
    ).toBe(false);
  });

  it("ticks only when displayed accuracy increases", () => {
    expect(
      shouldPlayAccuracyTick({
        targetAccuracy: 92,
        previousAccuracy: 14,
        nextAccuracy: 14,
      }),
    ).toBe(false);

    expect(
      shouldPlayAccuracyTick({
        targetAccuracy: 92,
        previousAccuracy: 14,
        nextAccuracy: 15,
      }),
    ).toBe(true);
  });
});

describe("lesson complete celebration guest trial mode", () => {
  let host: HTMLDivElement;
  let root: Root;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation((message: unknown, ...args) => {
      if (
        typeof message === "string" &&
        message.includes("non-boolean attribute `jsx`")
      ) {
        return;
      }
      if (
        typeof message === "string" &&
        message.includes("non-boolean attribute `global`")
      ) {
        return;
      }
      originalConsoleError(message, ...args);
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    consoleErrorSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it("shows signup and landing-page CTAs without upgrade button", async () => {
    await act(async () => {
      root.render(
        <LessonCompleteCelebration
          lessonTitle="5-position trial"
          accuracy={84}
          earnedStars={2}
          bestStars={2}
          sessionKind="guest_trial"
          onContinue={() => undefined}
          onReplay={() => undefined}
        />,
      );
      await Promise.resolve();
    });

    expect(host.textContent).toContain("Trial complete!");
    expect(host.textContent).toContain("Sign up");
    expect(host.textContent).toContain("Back to landing page");
    expect(host.textContent).not.toContain("Upgrade plans");
  });

  it("shows custom PGN training labels without upgrade button", async () => {
    await act(async () => {
      root.render(
        <LessonCompleteCelebration
          lessonTitle="Alice vs Bob"
          accuracy={91}
          earnedStars={3}
          bestStars={3}
          sessionKind="custom_pgn"
          modeLabel="Your Games"
          onContinue={() => undefined}
          onReplay={() => undefined}
        />,
      );
      await Promise.resolve();
    });

    expect(host.textContent).toContain("Training complete!");
    expect(host.textContent).toContain("Back to Your Games");
    expect(host.textContent).toContain("Train another set");
    expect(host.textContent).not.toContain("Upgrade plans");
  });

  it("shows a single return CTA for rating sparring", async () => {
    await act(async () => {
      root.render(
        <LessonCompleteCelebration
          lessonTitle="Rating Sparring"
          accuracy={76}
          earnedStars={2}
          bestStars={2}
          sessionKind="rating_sparring"
          modeLabel="Rating Sparring"
          onContinue={() => undefined}
          sparringPointsEarned={2}
          sparringCurrentScore={7}
          sparringGoal={10}
        />,
      );
      await Promise.resolve();
    });

    expect(host.textContent).toContain("Sparring complete!");
    expect(host.textContent).toContain("Back to Rating Sparring");
    expect(host.textContent).toContain("Sparring points earned");
    expect(host.textContent).toContain("+2");
    expect(host.textContent).toContain("7 / 10");
    expect(host.textContent).not.toContain("Get another game");
    expect(host.querySelectorAll("button")).toHaveLength(1);
  });

  it("supports a neutral trend-score completion without stars", async () => {
    await act(async () => {
      root.render(
        <LessonCompleteCelebration
          lessonTitle="Crazyhouse Rating Sparring"
          accuracy={74}
          earnedStars={0}
          bestStars={0}
          sessionKind="rating_sparring"
          modeLabel="Crazyhouse Rating Sparring"
          onContinue={() => undefined}
          scoreLabel="Trend score"
          showStars={false}
        />,
      );
      await Promise.resolve();
    });

    expect(host.textContent).toContain("Trend score");
    expect(host.textContent).not.toContain("Best stars on this lesson");
  });
});
