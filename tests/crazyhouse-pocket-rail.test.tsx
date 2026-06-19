import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CrazyhousePocketRail,
  CrazyhousePocketRows,
} from "@/components/train/crazyhouse-pocket-rail";

const pockets = {
  black: { pawn: 2, knight: 0, bishop: 0, rook: 1, queen: 0 },
  white: { pawn: 0, knight: 1, bishop: 0, rook: 0, queen: 1 },
};
const legalDrops = {
  pawn: ["a3", "b3"],
  knight: ["f7"],
  bishop: [],
  rook: ["d4"],
  queen: ["e5"],
} as const;

describe("Crazyhouse pocket rail", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("puts the opponent above the player and flips ownership with the board", () => {
    act(() => {
      root.render(
        <CrazyhousePocketRail
          legalDrops={legalDrops}
          onSelectRole={() => undefined}
          orientation="white"
          pockets={pockets}
          selectedRole={null}
          sideToMove="white"
        />,
      );
    });

    const halves = host.querySelectorAll("[data-crazyhouse-pocket-side]");
    expect(host.querySelectorAll("button")).toHaveLength(10);
    expect(halves[0]?.getAttribute("data-crazyhouse-pocket-side")).toBe("black");
    expect(halves[1]?.getAttribute("data-crazyhouse-pocket-side")).toBe("white");

    act(() => {
      root.render(
        <CrazyhousePocketRail
          legalDrops={legalDrops}
          onSelectRole={() => undefined}
          orientation="black"
          pockets={pockets}
          selectedRole={null}
          sideToMove="black"
        />,
      );
    });
    expect(host.querySelector("[data-crazyhouse-pocket-side]")?.getAttribute("data-crazyhouse-pocket-side")).toBe("white");
  });

  it("selects only a side-to-move role with legal destinations", () => {
    const onSelectRole = vi.fn();
    act(() => {
      root.render(
        <CrazyhousePocketRail
          legalDrops={legalDrops}
          onSelectRole={onSelectRole}
          orientation="white"
          pockets={pockets}
          selectedRole={null}
          sideToMove="white"
        />,
      );
    });

    const knight = host.querySelector("button[aria-label^='white knight']");
    const blackRook = host.querySelector("button[aria-label^='black rook']");
    expect(knight?.hasAttribute("disabled")).toBe(false);
    expect(blackRook?.hasAttribute("disabled")).toBe(true);

    act(() => knight?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(onSelectRole).toHaveBeenCalledWith("knight");
    expect(host.textContent).toContain("2");
    expect(host.querySelector("button[aria-label^='white pawn']")?.className).toContain("invisible");
    const count = host.querySelector("button[aria-label^='black pawn'] span:last-child");
    expect(count?.className).toContain("z-20");
    expect(count?.className).toContain("top-0");
    expect(knight?.className).toContain("touch-none");
    expect(knight?.className).toContain("select-none");
  });

  it("provides the same orientation-aware pockets in a mobile row layout", () => {
    act(() => {
      root.render(
        <CrazyhousePocketRows
          legalDrops={legalDrops}
          onSelectRole={() => undefined}
          orientation="black"
          pockets={pockets}
          selectedRole="rook"
          sideToMove="black"
        />,
      );
    });

    const rows = host.querySelectorAll("[data-crazyhouse-pocket-side]");
    expect(host.querySelector("[data-crazyhouse-pocket-rows]")).not.toBeNull();
    expect(rows[0]?.getAttribute("data-crazyhouse-pocket-side")).toBe("white");
    expect(rows[1]?.getAttribute("data-crazyhouse-pocket-side")).toBe("black");
    expect(host.querySelector("button[aria-label^='black rook']")?.getAttribute("aria-pressed")).toBe("true");
  });
});
