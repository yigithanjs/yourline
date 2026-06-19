import { Chess } from "chess.js";
import { describe, expect, it, vi } from "vitest";

import {
  classifyMoveDropQuality,
  evaluateQuickPlayUserTrialMoveQuality,
} from "@/lib/quick-play-move-quality";
import { createStockfishReliabilityDiagnostics } from "@/lib/stockfish-reliability";
import type { AnalysisResult } from "@/lib/quick-play-stockfish";

function createAnalysisResult(overrides?: Partial<AnalysisResult>): AnalysisResult {
  return {
    bestMoveUci: null,
    scoreCp: null,
    mateIn: null,
    depthReached: 18,
    multiPv: [],
    searchId: "test-search",
    completionReason: "bestmove",
    ownerMatched: true,
    diagnostics: createStockfishReliabilityDiagnostics(),
    ...overrides,
  };
}

describe("quick-play-move-quality", () => {
  it("maps win-drop thresholds to review colors", () => {
    expect(classifyMoveDropQuality(0)).toBe("neutral");
    expect(classifyMoveDropQuality(5)).toBe("yellow");
    expect(classifyMoveDropQuality(10)).toBe("orange");
    expect(classifyMoveDropQuality(15)).toBe("red");
  });

  it("keeps exact master moves neutral without needing an after eval", async () => {
    const analyze = vi
      .fn()
      .mockResolvedValue(createAnalysisResult({ scoreCp: 40, bestMoveUci: "d2d4" }));

    const quality = await evaluateQuickPlayUserTrialMoveQuality({
      analyze,
      baseFen: new Chess().fen(),
      moves: [{ from: "e2", to: "e4", promotion: null }],
      masterMovesUci: ["e2e4"],
      playerColor: "white",
      reviewDepth: 18,
      reviewMoveTimeMs: 1500,
    });

    expect(quality).toEqual(["neutral"]);
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it("marks a large non-best drop as red", async () => {
    const analyze = vi
      .fn()
      .mockResolvedValueOnce(
        createAnalysisResult({ scoreCp: 1000, bestMoveUci: "e2e4", searchId: "before" }),
      )
      .mockResolvedValueOnce(createAnalysisResult({ scoreCp: 0, searchId: "after" }));

    const quality = await evaluateQuickPlayUserTrialMoveQuality({
      analyze,
      baseFen: new Chess().fen(),
      moves: [{ from: "g1", to: "f3", promotion: null }],
      masterMovesUci: ["e2e4"],
      playerColor: "white",
      reviewDepth: 18,
      reviewMoveTimeMs: 1500,
    });

    expect(quality).toEqual(["red"]);
    expect(analyze).toHaveBeenCalledTimes(2);
  });
});
