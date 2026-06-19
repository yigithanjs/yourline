import { describe, expect, it } from "vitest";
import {
  createVariationLineId,
  validateVariation,
  type VariationMoveLike,
} from "@/lib/variation-id";

describe("variation id + validation", () => {
  const anchor = "fullgame:12";
  const baseFen = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 2 3";

  const lineA: VariationMoveLike[] = [
    { from: "g8", to: "f6" },
    { from: "d2", to: "d3" },
  ];

  it("creates deterministic ids for same anchor + sequence", () => {
    const first = createVariationLineId(anchor, lineA);
    const second = createVariationLineId(anchor, lineA);
    expect(first).toBe(second);
  });

  it("creates different ids when sequence differs", () => {
    const changed: VariationMoveLike[] = [
      { from: "g8", to: "f6" },
      { from: "d2", to: "d4" },
    ];
    expect(createVariationLineId(anchor, lineA)).not.toBe(createVariationLineId(anchor, changed));
  });

  it("validates legal variation sequences from base fen", () => {
    expect(validateVariation(baseFen, lineA)).toBe(true);
    expect(validateVariation(baseFen, [{ from: "a1", to: "a8" }])).toBe(false);
  });
});
