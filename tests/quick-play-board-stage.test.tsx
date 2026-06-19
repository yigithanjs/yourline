import React, { createRef } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickPlayBoardStage } from "@/components/quick-play/quick-play-board-stage";

describe("quick-play-board-stage", () => {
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

  it("renders notice, shine overlay, and resize handle", () => {
    const onResizeHandlePointerDown = vi.fn();

    act(() => {
      root.render(
        <QuickPlayBoardStage
          boardShellRef={createRef<HTMLDivElement>()}
          boardRef={createRef<HTMLDivElement>()}
          boardAccessory={<div data-testid="board-accessory">Pocket rail</div>}
          mobileBoardAccessory={<div data-testid="mobile-board-accessory">Pocket rows</div>}
          revealBranchMode
          ephemeralNotice={{ text: "Great move", tone: "success" }}
          boardShellStyle={{ width: 420 }}
          revealMode
          analysisEnabled
          analysisBarValue={73}
          checkmateEvalBarWhitePercent={40}
          targetLineShineActive
          showResizeHandle
          isResizing={false}
          onResizeHandlePointerDown={onResizeHandlePointerDown}
        />,
      );
    });

    expect(host.textContent).toContain("Great move");
    expect(host.textContent).toContain("Pocket rail");
    expect(host.textContent).toContain("Pocket rows");
    expect(host.querySelector("[data-testid='board-accessory']")?.nextElementSibling).not.toBeNull();
    expect(host.querySelector(".quickplay-target-line-shine")).not.toBeNull();

    const resizeButton = host.querySelector('button[aria-label*="Resize board"]');
    expect(resizeButton).not.toBeNull();

    act(() => {
      resizeButton?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    });

    expect(onResizeHandlePointerDown).toHaveBeenCalledTimes(1);
  });

  it("hides reveal-only elements outside reveal mode", () => {
    act(() => {
      root.render(
        <QuickPlayBoardStage
          boardShellRef={createRef<HTMLDivElement>()}
          boardRef={createRef<HTMLDivElement>()}
          revealBranchMode={false}
          ephemeralNotice={null}
          boardShellStyle={{}}
          revealMode={false}
          analysisEnabled={false}
          analysisBarValue={50}
          checkmateEvalBarWhitePercent={null}
          targetLineShineActive={false}
          showResizeHandle={false}
          isResizing={false}
          onResizeHandlePointerDown={() => undefined}
        />,
      );
    });

    expect(host.textContent).not.toContain("Great move");
    expect(host.querySelector(".quickplay-target-line-shine")).toBeNull();
    expect(host.querySelector('button[aria-label*="Resize board"]')).toBeNull();
  });
});
