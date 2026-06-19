import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickPlayPlayPanel } from "@/components/quick-play/quick-play-play-panel";

describe("quick-play-play-panel", () => {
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

  it("renders play-state details and fires actions", () => {
    const onEndLineEarly = vi.fn();
    const onReset = vi.fn();

    act(() => {
      root.render(
        <QuickPlayPlayPanel
          playPromptSegments={[
            { text: "Capablanca", tone: "player" },
            { text: " to move against Alekhine." },
          ]}
          showPreparingReview
          preparingReviewText="Preparing review"
          enginePendingMove
          stockfishThinkingText="Stockfish is thinking"
          movesText="Moves"
          moveRows={[
            { moveNumber: 1, white: "e4", black: "e5" },
            { moveNumber: 2, white: "Nf3", black: "Nc6" },
          ]}
          allowEarlyStop
          onEndLineEarly={onEndLineEarly}
          endLineEarlyDisabled={false}
          finishNowText="Finish now"
          onReset={onReset}
          resetDisabled={false}
          resetPositionText="Reset position"
          resetsRemaining={2}
        />,
      );
    });

    expect(host.textContent).toContain("Capablanca");
    expect(host.textContent).toContain("Preparing review");
    expect(host.textContent).toContain("e4");
    expect(host.textContent).toContain("Nc6");
    expect(host.textContent).toContain("2");

    const buttons = Array.from(host.querySelectorAll("button"));
    const finishButton = buttons.find((button) => button.textContent === "Finish now");
    const resetButton = buttons.find((button) => button.textContent?.includes("Reset position"));

    expect(finishButton).not.toBeUndefined();
    expect(resetButton).not.toBeUndefined();

    act(() => {
      finishButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      resetButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onEndLineEarly).toHaveBeenCalledTimes(1);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("keeps action buttons disabled when requested", () => {
    act(() => {
      root.render(
        <QuickPlayPlayPanel
          playPromptSegments={[{ text: "Prompt" }]}
          showPreparingReview={false}
          preparingReviewText="Preparing review"
          enginePendingMove={false}
          stockfishThinkingText="Stockfish is thinking"
          movesText="Moves"
          moveRows={[{ moveNumber: 1, white: "?", black: "?" }]}
          allowEarlyStop
          onEndLineEarly={() => undefined}
          endLineEarlyDisabled
          finishNowText="Finish now"
          onReset={() => undefined}
          resetDisabled
          resetPositionText="Reset position"
          resetsRemaining={0}
        />,
      );
    });

    const buttons = Array.from(host.querySelectorAll("button"));
    const finishButton = buttons.find((button) => button.textContent === "Finish now");
    const resetButton = buttons.find((button) => button.textContent?.includes("Reset position"));

    expect(finishButton?.hasAttribute("disabled")).toBe(true);
    expect(resetButton?.hasAttribute("disabled")).toBe(true);
  });
});
