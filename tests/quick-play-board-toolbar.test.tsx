import React, { createRef } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickPlayBoardToolbar } from "@/components/quick-play/quick-play-board-toolbar";

describe("quick-play-board-toolbar", () => {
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

  it("renders reveal save controls and fires actions", () => {
    const onSaveRevealToAnalysis = vi.fn();
    const onToggleSaveMenu = vi.fn();
    const onSelectSaveScope = vi.fn();
    const onFlipBoard = vi.fn();

    act(() => {
      root.render(
        <QuickPlayBoardToolbar
          boardLegendEntries={[
            { color: "white", label: "You" },
            { color: "black", label: "Stockfish" },
          ]}
          revealMode
          saveMenuRef={createRef<HTMLDivElement>()}
          saveMenuPanelRef={createRef<HTMLDivElement>()}
          saveSnapshotPending={false}
          onSaveRevealToAnalysis={onSaveRevealToAnalysis}
          saveScope="position"
          onToggleSaveMenu={onToggleSaveMenu}
          saveMenuOpen
          saveMenuPosition={{ top: 10, left: 20, width: 120 }}
          onSelectSaveScope={onSelectSaveScope}
          savingText="Saving"
          savePositionShortText="Save position"
          saveFullGameShortText="Save game"
          saveStartPositionText="Save start position"
          saveFullGameText="Save full game"
          openSaveOptionsText="Open save options"
          saveOptionStartPositionText="Save start position"
          saveOptionFullGameText="Save full game"
          onFlipBoard={onFlipBoard}
          boardFlipped={false}
          normalBoardText="Normal board"
          flipBoardText="Flip board"
        />,
      );
    });

    expect(host.textContent).toContain("You");
    expect(host.textContent).toContain("Stockfish");
    expect(host.textContent).toContain("Save start position");
    expect(host.textContent).toContain("Flip board");

    const buttons = Array.from(host.querySelectorAll("button"));
    act(() => {
      buttons[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[2]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[3]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      buttons[4]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onSaveRevealToAnalysis).toHaveBeenCalledTimes(1);
    expect(onToggleSaveMenu).toHaveBeenCalledTimes(1);
    expect(onSelectSaveScope).toHaveBeenCalledWith("position");
    expect(onSelectSaveScope).toHaveBeenCalledWith("full_game");
    expect(onFlipBoard).toHaveBeenCalledTimes(1);
  });

  it("hides save controls outside reveal mode", () => {
    act(() => {
      root.render(
        <QuickPlayBoardToolbar
          boardLegendEntries={[
            { color: "white", label: "Master" },
            { color: "black", label: "Opponent" },
          ]}
          revealMode={false}
          saveMenuRef={createRef<HTMLDivElement>()}
          saveMenuPanelRef={createRef<HTMLDivElement>()}
          saveSnapshotPending={false}
          onSaveRevealToAnalysis={() => undefined}
          saveScope="position"
          onToggleSaveMenu={() => undefined}
          saveMenuOpen={false}
          saveMenuPosition={null}
          onSelectSaveScope={() => undefined}
          savingText="Saving"
          savePositionShortText="Save position"
          saveFullGameShortText="Save game"
          saveStartPositionText="Save start position"
          saveFullGameText="Save full game"
          openSaveOptionsText="Open save options"
          saveOptionStartPositionText="Save start position"
          saveOptionFullGameText="Save full game"
          onFlipBoard={() => undefined}
          boardFlipped
          normalBoardText="Normal board"
          flipBoardText="Flip board"
        />,
      );
    });

    expect(host.textContent).toContain("Master");
    expect(host.textContent).toContain("Opponent");
    expect(host.textContent).not.toContain("Save start position");
    expect(host.textContent).toContain("Normal board");
  });
});
