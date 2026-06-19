import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickPlayRevealControls } from "@/components/quick-play/quick-play-reveal-controls";

describe("quick-play-reveal-controls", () => {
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

  it("renders desktop controls and fires actions", () => {
    const onFirst = vi.fn();
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onLast = vi.fn();
    const onNextPosition = vi.fn();

    act(() => {
      root.render(
        <QuickPlayRevealControls
          onFirst={onFirst}
          canFirst
          firstText="First"
          onPrev={onPrev}
          canPrev
          prevText="Prev"
          onNext={onNext}
          canNext
          nextText="Next"
          onLast={onLast}
          canLast
          lastText="Last"
          onNextPosition={onNextPosition}
          nextPuzzleText="Next puzzle"
        />,
      );
    });

    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons).toHaveLength(5);

    act(() => {
      buttons[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[2]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[3]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[4]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onFirst).toHaveBeenCalledTimes(1);
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onLast).toHaveBeenCalledTimes(1);
    expect(onNextPosition).toHaveBeenCalledTimes(1);
  });

  it("renders mobile controls with disabled states", () => {
    act(() => {
      root.render(
        <QuickPlayRevealControls
          mobile
          onFirst={() => undefined}
          canFirst={false}
          firstText="First"
          onPrev={() => undefined}
          canPrev={false}
          prevText="Prev"
          onNext={() => undefined}
          canNext={false}
          nextText="Next"
          onLast={() => undefined}
          canLast={false}
          lastText="Last"
          onNextPosition={() => undefined}
          nextPuzzleText="Next puzzle"
        />,
      );
    });

    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons).toHaveLength(5);
    expect(buttons.slice(0, 4).every((button) => button.hasAttribute("disabled"))).toBe(true);
    expect(host.textContent).toContain("Next puzzle");
  });
});
