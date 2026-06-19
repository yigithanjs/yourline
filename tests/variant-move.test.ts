import { describe, expect, it } from "vitest";

import {
  areVariantUciMovesEqual,
  normalizeVariantUci,
  parseVariantMove,
  variantMoveLastMoveSquares,
} from "@/lib/variants/variant-move";

describe("variant move parser", () => {
  it("parses board moves and promotions", () => {
    expect(parseVariantMove("e2e4")).toEqual({
      from: "e2",
      kind: "board",
      promotion: null,
      to: "e4",
      uci: "e2e4",
    });
    expect(parseVariantMove("a7a8Q")).toMatchObject({
      from: "a7",
      kind: "board",
      promotion: "q",
      to: "a8",
      uci: "a7a8q",
    });
  });

  it("parses drops without inventing a source square", () => {
    const drop = parseVariantMove("N@f7");

    expect(drop).toEqual({
      kind: "drop",
      role: "knight",
      to: "f7",
      uci: "N@f7",
    });
    expect(drop && "from" in drop).toBe(false);
    expect(drop && variantMoveLastMoveSquares(drop)).toEqual(["f7"]);
    expect(normalizeVariantUci("n@f7")).toBe("N@f7");
    expect(areVariantUciMovesEqual("n@f7", "N@f7")).toBe(true);
  });

  it("rejects malformed variant moves", () => {
    expect(parseVariantMove("Nf7")).toBeNull();
    expect(parseVariantMove("K@f7")).toBeNull();
    expect(parseVariantMove("N@f9")).toBeNull();
  });
});
