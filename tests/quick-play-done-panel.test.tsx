import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickPlayDonePanel } from "@/components/quick-play/quick-play-done-panel";

describe("quick-play-done-panel", () => {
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

  it("renders summary metrics and fires focus actions", () => {
    const onContinuePlan = vi.fn();
    const onRunFixPack = vi.fn();
    const onRunSpacedReview = vi.fn();
    const onRestart = vi.fn();
    const onBackToDashboard = vi.fn();

    act(() => {
      root.render(
        <QuickPlayDonePanel
          setCompleteText="Set complete"
          completedPuzzles={4}
          totalPuzzles={5}
          puzzlesCompletedText="puzzles completed"
          setAccuracyText="Set accuracy"
          setAccuracyValue="82.4%"
          trendText="Trend"
          trendLabel="Improving"
          trendDeltaValue="+3.5"
          verdictDistributionText="Verdict distribution"
          tierRows={[
            { key: "solid", label: "Solid", count: 2, ratio: 50 },
            { key: "off", label: "Off plan", count: 2, ratio: 50 },
          ]}
          topCriticalMomentsText="Top critical moments"
          criticalMoments={[{ puzzleIndex: 3, san: "Nf3", lossCp: 84.2 }]}
          puzzleText="Puzzle"
          noMajorDropsText="No major drops"
          nextFocus="Keep pressure on central structures."
          focusRecommendationTargetCount={6}
          continuePlanText="Continue plan"
          runFixPackText="Run fix pack"
          reviewWeakPositionsText="Review weak positions"
          needMoreDataText="Need more data"
          onContinuePlan={onContinuePlan}
          onRunFixPack={onRunFixPack}
          onRunSpacedReview={onRunSpacedReview}
          restartSessionText="Restart session"
          backToDashboardText="Back to dashboard"
          onRestart={onRestart}
          onBackToDashboard={onBackToDashboard}
        />,
      );
    });

    expect(host.textContent).toContain("Set complete");
    expect(host.textContent).toContain("82.4%");
    expect(host.textContent).toContain("Improving (+3.5)");
    expect(host.textContent).toContain("Puzzle 3: Nf3");
    expect(host.textContent).toContain("-84 cp");

    const buttons = Array.from(host.querySelectorAll("button"));
    act(() => {
      buttons[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[2]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[3]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[4]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onContinuePlan).toHaveBeenCalledTimes(1);
    expect(onRunFixPack).toHaveBeenCalledTimes(1);
    expect(onRunSpacedReview).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(onBackToDashboard).toHaveBeenCalledTimes(1);
  });

  it("shows the fallback message when no focus plan is available", () => {
    act(() => {
      root.render(
        <QuickPlayDonePanel
          setCompleteText="Set complete"
          completedPuzzles={1}
          totalPuzzles={1}
          puzzlesCompletedText="puzzles completed"
          setAccuracyText="Set accuracy"
          setAccuracyValue="100%"
          trendText="Trend"
          trendLabel="Stable"
          trendDeltaValue="+0.0"
          verdictDistributionText="Verdict distribution"
          tierRows={[{ key: "exact", label: "Exact", count: 1, ratio: 100 }]}
          topCriticalMomentsText="Top critical moments"
          criticalMoments={[]}
          puzzleText="Puzzle"
          noMajorDropsText="No major drops"
          nextFocus="Keep going."
          focusRecommendationTargetCount={null}
          continuePlanText="Continue plan"
          runFixPackText="Run fix pack"
          reviewWeakPositionsText="Review weak positions"
          needMoreDataText="Need more data"
          onContinuePlan={() => undefined}
          onRunFixPack={() => undefined}
          onRunSpacedReview={() => undefined}
          restartSessionText="Restart session"
          backToDashboardText="Back to dashboard"
          onRestart={() => undefined}
          onBackToDashboard={() => undefined}
        />,
      );
    });

    expect(host.textContent).toContain("Need more data");
    expect(host.textContent).toContain("No major drops");
  });
});
