import { describe, expect, it } from "vitest";

import { clampFairyReportedDepth } from "@/lib/variants/fairy-stockfish-runtime";

describe("Fairy Stockfish displayed depth", () => {
  it("caps variant internal iteration depths to the requested review depth", () => {
    expect(clampFairyReportedDepth(245, 6)).toBe(6);
    expect(clampFairyReportedDepth(7, 12)).toBe(7);
    expect(clampFairyReportedDepth(-1, 6)).toBe(0);
  });
});
