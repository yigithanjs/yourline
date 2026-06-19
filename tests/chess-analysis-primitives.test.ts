import { describe, expect, it } from "vitest";
import {
  bestMoveSanFromFen,
  isGameOverFen,
  keepDeeperAnalysisFrame,
  moveEquals,
  parseDepth,
  resolveCheckmateEvalBarWhitePercent,
  toVariationMoves,
} from "@/lib/chess-analysis-primitives";

describe("chess analysis primitives", () => {
  it("parses engine depth lines", () => {
    expect(parseDepth("info depth 18 seldepth 24")).toBe(18);
    expect(parseDepth("info string waiting")).toBeNull();
  });

  it("compares moves and converts them to variation moves", () => {
    const baseMove: { from: string; to: string; promotion: string | null } = {
      from: "e2",
      to: "e4",
      promotion: null,
    };
    expect(moveEquals(baseMove, { from: "e2", to: "e4", promotion: null })).toBe(true);
    expect(moveEquals(baseMove, { from: "e2", to: "e4", promotion: "q" })).toBe(false);
    expect(toVariationMoves([baseMove, { from: "e7", to: "e5", promotion: null }])).toEqual([
      { from: "e2", to: "e4", promotion: null },
      { from: "e7", to: "e5", promotion: null },
    ]);
  });

  it("keeps the deeper frame and preserves missing fields", () => {
    const previous: {
      fen: string;
      scoreCp: number | null;
      mateIn: number | null;
      bestMoveUci: string | null;
      bestMoveSan: string | null;
      depth: number | null;
      multiPv: Array<{ pv: number }>;
    } = {
      fen: "fen_a",
      scoreCp: 32,
      mateIn: null,
      bestMoveUci: "e2e4",
      bestMoveSan: "e4",
      depth: 18,
      multiPv: [{ pv: 1 }],
    };

    const shallower = {
      ...previous,
      scoreCp: 20,
      depth: 16,
      multiPv: [],
    };

    expect(keepDeeperAnalysisFrame(previous, shallower)).toBe(previous);

    const deeperMissingFields = {
      ...previous,
      scoreCp: null,
      bestMoveUci: null,
      bestMoveSan: null,
      depth: 20,
      multiPv: [],
    };

    expect(keepDeeperAnalysisFrame(previous, deeperMissingFields)).toEqual({
      ...deeperMissingFields,
      scoreCp: 32,
      bestMoveUci: "e2e4",
      bestMoveSan: "e4",
      multiPv: [{ pv: 1 }],
    });
  });

  it("resolves SAN and terminal board state from FEN", () => {
    const startFen = "rn1qkbnr/pppb1ppp/3pp3/8/3PP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4";
    expect(bestMoveSanFromFen(startFen, "f1d3")).toBe("Bd3");
    expect(bestMoveSanFromFen(startFen, null)).toBeNull();

    const mateFen = "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1";
    expect(isGameOverFen(mateFen)).toBe(true);
    expect(resolveCheckmateEvalBarWhitePercent(mateFen)).toBe(100);
  });
});
