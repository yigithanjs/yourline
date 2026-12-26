import { Chess } from "chess.js";
import { describe, expect, it, vi } from "vitest";

import {
  computeQuickPlayCanonicalMasterReference,
  computeQuickPlayEvalDeltaCp,
  evaluateQuickPlayLineScoring,
} from "@/lib/quick-play-summary-analysis";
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

describe("quick-play-summary-analysis", () => {
  it("computes eval delta from the player's perspective", () => {
    expect(computeQuickPlayEvalDeltaCp(100, 200, "white")).toBe(100);
    expect(computeQuickPlayEvalDeltaCp(100, 200, "black")).toBe(-100);
  });

  it("evaluates a simple exact-game move line", async () => {
    const getReviewAnalysis = vi
      .fn()
      .mockResolvedValueOnce(
        createAnalysisResult({
          scoreCp: 50,
          multiPv: [
            { multipv: 1, scoreCp: 60, mateIn: null, bestMoveUci: "e2e4", pvUci: ["e2e4"] },
            { multipv: 2, scoreCp: 20, mateIn: null, bestMoveUci: "d2d4", pvUci: ["d2d4"] },
          ],
        }),
      )
      .mockResolvedValueOnce(createAnalysisResult({ scoreCp: 60 }))
      .mockResolvedValueOnce(createAnalysisResult({ scoreCp: 60 }));

    const result = await evaluateQuickPlayLineScoring({
      baseFen: new Chess().fen(),
      moves: [{ san: "e4", from: "e2", to: "e4", promotion: null }],
      masterMovesUci: ["e2e4"],
      playerColor: "white",
      getReviewAnalysis,
    });

    expect(result.moveDetails).toHaveLength(1);
    expect(result.moveDetails[0]?.isExactGameMove).toBe(true);
    expect(result.moveDetails[0]?.masterMoveSan).toBe("e4");
    expect(result.accuracy?.puzzleAccuracy).toBe(100);
  });

  it("scores a delivered checkmate from the terminal board instead of a stale engine reply", async () => {
    const getReviewAnalysis = vi.fn().mockResolvedValueOnce(
      createAnalysisResult({
        scoreCp: -200,
        multiPv: [
          {
            multipv: 1,
            scoreCp: 2800,
            mateIn: 1,
            bestMoveUci: "f7e8",
            pvUci: ["f7e8"],
          },
          { multipv: 2, scoreCp: -220, mateIn: null, bestMoveUci: "f7f6", pvUci: ["f7f6"] },
        ],
      }),
    );

    const result = await evaluateQuickPlayLineScoring({
      baseFen: "6k1/5Q2/6K1/8/8/8/8/8 w - - 0 1",
      moves: [{ san: "Qe8#", from: "f7", to: "e8", promotion: null }],
      masterMovesUci: [],
      playerColor: "white",
      getReviewAnalysis,
    });

    expect(getReviewAnalysis).toHaveBeenCalledTimes(1);
    expect(result.moveDetails).toHaveLength(1);
    expect(result.moveDetails[0]?.san).toBe("Qe8#");
    expect(result.moveDetails[0]?.lossCp).toBe(0);
    expect(result.moveDetails[0]?.moveAccuracy).toBe(100);
    expect(result.accuracy?.puzzleAccuracy).toBe(100);
  });

  it("trusts the root top move score when a black-to-move line matches Stockfish", async () => {
    const getReviewAnalysis = vi
      .fn()
      .mockResolvedValueOnce(
        createAnalysisResult({
          scoreCp: -520,
          multiPv: [
            {
              multipv: 1,
              scoreCp: -520,
              mateIn: null,
              bestMoveUci: "d5e4",
              pvUci: ["d5e4"],
            },
            {
              multipv: 2,
              scoreCp: -260,
              mateIn: null,
              bestMoveUci: "e8e4",
              pvUci: ["e8e4"],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(createAnalysisResult({ scoreCp: 350 }));

    const result = await evaluateQuickPlayLineScoring({
      baseFen: "2b1rrk1/5ppp/p7/1p1pqN1Q/4B3/P1P1R3/1P4PP/5RK1 b - - 0 23",
      moves: [{ san: "dxe4", from: "d5", to: "e4", promotion: null }],
      masterMovesUci: ["d5e4"],
      playerColor: "black",
      getReviewAnalysis,
    });

    expect(result.moveDetails).toHaveLength(1);
    expect(result.moveDetails[0]?.isExactGameMove).toBe(true);
    expect(result.moveDetails[0]?.lossCp).toBe(0);
    expect(result.moveDetails[0]?.winPercentLoss).toBe(0);
    expect(result.moveDetails[0]?.vsMasterWinDelta).toBe(0);
    expect(result.moveDetails[0]?.moveAccuracy).toBe(100);
    expect(result.accuracy?.puzzleAccuracy).toBe(100);
  });

  it("returns unavailable canonical reference when position data is missing", async () => {
    const result = await computeQuickPlayCanonicalMasterReference({
      position: null,
      playerColor: "white",
      requiredUserMoves: 1,
      evaluateUserLineScoring: vi.fn(),
    });

    expect(result.status).toBe("unavailable");
    expect(result.unavailableReason).toContain("Reference data");
  });
});

it("does not score a partially analyzed sequence", async () => {
  const game = new Chess();
  const moves = ["e4", "e5", "Nf3"].map((san) => game.move(san));
  const result = await evaluateQuickPlayLineScoring({
    baseFen: new Chess().fen(), playerColor: "white", moves,
    masterMovesUci: moves.map((m) => m.lan),
    getReviewAnalysis: vi.fn().mockResolvedValueOnce(createAnalysisResult({
      scoreCp: 0, multiPv: [{ multipv: 1, scoreCp: 0, bestMoveUci: "e2e4", mateIn: null, pvUci: ["e2e4"] }],
    })).mockResolvedValue(createAnalysisResult()),
  });
  expect(result.moveDetails).toHaveLength(1);
  expect(result.accuracy).toBeNull();
});
