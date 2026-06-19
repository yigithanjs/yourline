import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { QuickPlaySessionHeader } from "@/components/quick-play/quick-play-session-header";

describe("quick-play-session-header", () => {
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
  });

  it("renders puzzle progress and daily reset countdown", () => {
    act(() => {
      root.render(
        <QuickPlaySessionHeader
          puzzleLabel="Puzzle 2 / 5"
          showDailyReset
          dailyResetInText="Daily reset in"
          dailySetCountdown="02:13:55"
          totalPositions={5}
          currentIndex={1}
        />,
      );
    });

    expect(host.textContent).toContain("Puzzle 2 / 5");
    expect(host.textContent).toContain("Daily reset in 02:13:55 UTC");

    const steps = Array.from(host.querySelectorAll("[data-completed]"));
    expect(steps).toHaveLength(5);
    expect(steps[0]?.getAttribute("data-completed")).toBe("true");
    expect(steps[1]?.getAttribute("data-completed")).toBe("true");
    expect(steps[2]?.getAttribute("data-completed")).toBe("false");
  });

  it("hides the countdown outside quick play sessions", () => {
    act(() => {
      root.render(
        <QuickPlaySessionHeader
          puzzleLabel="Puzzle 1 / 3"
          showDailyReset={false}
          dailyResetInText="Daily reset in"
          dailySetCountdown="00:00:00"
          totalPositions={3}
          currentIndex={0}
        />,
      );
    });

    expect(host.textContent).toContain("Puzzle 1 / 3");
    expect(host.textContent).not.toContain("Daily reset in");
  });

  it("shows rating sparring points when provided", () => {
    act(() => {
      root.render(
        <QuickPlaySessionHeader
          puzzleLabel="Puzzle 1 / 4"
          showDailyReset={false}
          dailyResetInText="Daily reset in"
          dailySetCountdown="00:00:00"
          totalPositions={4}
          currentIndex={0}
          sparringPointsLabel="Sparring"
          sparringPointsValue={2}
        />,
      );
    });

    expect(host.textContent).toContain("Puzzle 1 / 4");
    expect(host.textContent).toContain("Sparring +2");
  });
});
