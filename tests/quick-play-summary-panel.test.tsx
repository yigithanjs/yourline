import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickPlaySummaryPanel } from "@/components/quick-play/quick-play-summary-panel";

describe("quick-play-summary-panel", () => {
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

  it("renders the comparison summary and fires actions", () => {
    const onToggleSummaryScoreGuide = vi.fn();
    const onContinue = vi.fn();

    act(() => {
      root.render(
        <QuickPlaySummaryPanel
          summaryEndedEarly
          noUserMovesSummary={false}
          partialAttemptText="Partial attempt"
          summaryTitle="Title"
          summarySubtitle="Subtitle"
          comparisonCardClass="border-test"
          didYouPlayBetterText="Did you play better?"
          comparisonHeadline="Very close"
          showAccuracyBoxes
          yourPerspectiveLabel="You"
          userAccuracyLabel="91%"
          masterDisplayName="Capablanca"
          masterAccuracyLabel="88%"
          comparisonDetail="You stayed close to the master line."
          masterReferenceStatusClass="status-test"
          masterReferenceStatusLine="Reference ready"
          showSummaryScoreGuide={false}
          onToggleSummaryScoreGuide={onToggleSummaryScoreGuide}
          summaryScoreGuideToggle="Why these scores?"
          summaryScoreGuideTitle="Read these scores correctly"
          summaryUserScoreGuide="User guide"
          summaryMasterScoreGuide="Master guide"
          exploreMasterText="Explore how Capablanca continued."
          onContinue={onContinue}
          continueDisabled={false}
          continueText="Continue"
          calculatingText="Calculating"
        />,
      );
    });

    expect(host.textContent).toContain("Partial attempt");
    expect(host.textContent).toContain("Very close");
    expect(host.textContent).toContain("91%");
    expect(host.textContent).toContain("88%");

    const buttons = Array.from(host.querySelectorAll("button"));
    const guideButton = buttons.find((button) => button.textContent?.includes("Why these scores?"));
    expect(guideButton).not.toBeUndefined();
    act(() => {
      guideButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onToggleSummaryScoreGuide).toHaveBeenCalledTimes(1);

    const continueButton = buttons.find((button) => button.textContent === "Continue");
    expect(continueButton).not.toBeUndefined();
    act(() => {
      continueButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("renders the no-user-moves state and calculating label", () => {
    act(() => {
      root.render(
        <QuickPlaySummaryPanel
          summaryEndedEarly={false}
          noUserMovesSummary
          partialAttemptText="Partial attempt"
          summaryTitle="Solid attempt"
          summarySubtitle="Play at least one move next time."
          comparisonCardClass=""
          didYouPlayBetterText="Did you play better?"
          comparisonHeadline="Unused"
          showAccuracyBoxes={false}
          yourPerspectiveLabel="You"
          userAccuracyLabel={null}
          masterDisplayName="Capablanca"
          masterAccuracyLabel={null}
          comparisonDetail="Unused"
          masterReferenceStatusClass=""
          masterReferenceStatusLine="Reference unavailable"
          showSummaryScoreGuide={false}
          onToggleSummaryScoreGuide={() => undefined}
          summaryScoreGuideToggle="Why these scores?"
          summaryScoreGuideTitle="Read these scores correctly"
          summaryUserScoreGuide="User guide"
          summaryMasterScoreGuide="Master guide"
          exploreMasterText="Explore how Capablanca continued."
          onContinue={() => undefined}
          continueDisabled
          continueText="Continue"
          calculatingText="Calculating"
        />,
      );
    });

    expect(host.textContent).toContain("Solid attempt");
    expect(host.textContent).toContain("Play at least one move next time.");
    const disabledButton = Array.from(host.querySelectorAll("button")).find(
      (button) => button.textContent === "Calculating",
    );
    expect(disabledButton).not.toBeUndefined();
    expect(disabledButton?.hasAttribute("disabled")).toBe(true);
  });

  it("supports one custom trend metric instead of accuracy comparison boxes", () => {
    act(() => {
      root.render(
        <QuickPlaySummaryPanel
          summaryEndedEarly={false}
          noUserMovesSummary={false}
          partialAttemptText="Partial attempt"
          summaryTitle="Title"
          summarySubtitle="Subtitle"
          comparisonCardClass=""
          didYouPlayBetterText="How did the position trend?"
          comparisonHeadline="Position trend: 78"
          comparisonMetrics={<div>Trend meter only</div>}
          showAccuracyBoxes={false}
          yourPerspectiveLabel="You"
          userAccuracyLabel={null}
          masterDisplayName="Historical line"
          masterAccuracyLabel={null}
          comparisonDetail="1 favorable transition"
          masterReferenceStatusClass=""
          masterReferenceStatusLine="Historical line analyzed"
          showSummaryScoreGuide={false}
          onToggleSummaryScoreGuide={() => undefined}
          summaryScoreGuideToggle="How scoring works"
          summaryScoreGuideTitle="Crazyhouse line scoring"
          summaryUserScoreGuide="Unused"
          summaryMasterScoreGuide="Unused"
          exploreMasterText="Explore"
          onContinue={() => undefined}
          continueDisabled={false}
          continueText="Continue"
          calculatingText="Calculating"
        />,
      );
    });

    expect(host.textContent).toContain("Trend meter only");
    expect(host.textContent).not.toContain("vs");
  });
});
