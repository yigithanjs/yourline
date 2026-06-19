import { describe, expect, it } from "vitest";

import { selectRandomVariantMoments } from "@/lib/variants/variant-moment-selection";
import type { VariantReplayMoment } from "@/lib/variants/variant-runtime-types";

function buildMoment(ply: number): VariantReplayMoment {
  return {
    fen: `probe-${ply} ${ply % 2 === 0 ? "w" : "b"}`,
    gameOver: false,
    legalMoveCount: 20,
    masterLineUci: ["a2a3", "a7a6", "b2b3", "b7b6"],
    ply,
    sideToMove: ply % 2 === 0 ? "white" : "black",
  };
}

describe("variant moment selection", () => {
  it("selects playable, spaced moments without applying a Standard evaluation filter", () => {
    const moments = Array.from({ length: 50 }, (_, ply) => buildMoment(ply));
    const selected = selectRandomVariantMoments(moments, {
      random: () => 0.25,
      trainSide: "white",
    });

    expect(selected).toHaveLength(4);
    expect(selected.every((moment) => moment.sideToMove === "white")).toBe(true);
    expect(selected.every((moment) => moment.legalMoveCount > 0)).toBe(true);
    expect(selected.every((moment) => moment.ply >= 12)).toBe(true);
    for (let index = 1; index < selected.length; index += 1) {
      expect(selected[index].ply - selected[index - 1].ply).toBeGreaterThanOrEqual(8);
    }
  });

  it("supports a stricter opening cutoff without adding an evaluation filter", () => {
    const moments = Array.from({ length: 40 }, (_, ply) => buildMoment(ply));
    const selected = selectRandomVariantMoments(moments, {
      minPlyGap: 2,
      minStartPly: 12,
      random: () => 0,
      targetCount: 4,
      trainSide: "white",
    });

    expect(selected).toHaveLength(4);
    expect(selected.every((moment) => moment.ply >= 12)).toBe(true);
  });

  it("spreads positions across the game timeline and never weakens the requested gap", () => {
    const moments = Array.from({ length: 80 }, (_, ply) => buildMoment(ply));
    const selected = selectRandomVariantMoments(moments, {
      minPlyGap: 12,
      minStartPly: 20,
      random: () => 0,
      targetCount: 4,
      trainSide: "white",
    });

    expect(selected).toHaveLength(4);
    expect(selected[0].ply).toBeLessThan(35);
    expect(selected.at(-1)?.ply).toBeGreaterThan(60);
    for (let index = 1; index < selected.length; index += 1) {
      expect(selected[index].ply - selected[index - 1].ply).toBeGreaterThanOrEqual(12);
    }
  });

  it("rejects terminal and too-short continuation moments", () => {
    const moments = Array.from({ length: 20 }, (_, ply) => buildMoment(ply));
    moments[2] = { ...moments[2], gameOver: true };
    moments[4] = { ...moments[4], masterLineUci: ["a2a3"] };

    const selected = selectRandomVariantMoments(moments, {
      minPlyGap: 2,
      random: () => 0,
      targetCount: 3,
      trainSide: "white",
    });

    expect(selected.map((moment) => moment.ply)).not.toContain(2);
    expect(selected.map((moment) => moment.ply)).not.toContain(4);
  });
});
