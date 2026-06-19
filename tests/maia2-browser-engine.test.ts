import { describe, expect, it } from "vitest";

import { MAIA2_MOVE_SPACE, mirrorMaia2Move } from "@/lib/maia2/maia2-move-space";
import { toMaia2RatingCategory } from "@/lib/maia2/maia2-ratings";
import { prepareMaia2Input } from "@/lib/maia2/maia2-tensor";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("Maia-2 browser preprocessing", () => {
  it("matches the verified Maia-2 move-space shape and start-position indices", () => {
    expect(MAIA2_MOVE_SPACE).toHaveLength(1880);
    expect(MAIA2_MOVE_SPACE[44]).toBe("b1c3");
    expect(MAIA2_MOVE_SPACE[45]).toBe("b1a3");
    expect(MAIA2_MOVE_SPACE[169]).toBe("g1f3");
    expect(MAIA2_MOVE_SPACE[311]).toBe("e2e4");

    const prepared = prepareMaia2Input(START_FEN);
    expect(prepared.legalIndices).toEqual([
      44, 45, 168, 169, 203, 205, 227, 229, 253, 256, 282, 285, 311, 314, 340,
      343, 369, 372, 396, 398,
    ]);
  });

  it("mirrors black-to-move legal moves into Maia's white-perspective space", () => {
    expect(mirrorMaia2Move("e7e5")).toBe("e2e4");
    const prepared = prepareMaia2Input(
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    );
    const legalMoves = prepared.legalIndices.map((index) => MAIA2_MOVE_SPACE[index]);
    expect(legalMoves).toContain("e2e4");
    expect(prepared.blackToMove).toBe(true);
  });

  it("uses Maia-2 rating buckets", () => {
    expect(toMaia2RatingCategory(900)).toBe(0);
    expect(toMaia2RatingCategory(1500)).toBe(5);
    expect(toMaia2RatingCategory(1900)).toBe(9);
    expect(toMaia2RatingCategory(2200)).toBe(10);
  });
});

