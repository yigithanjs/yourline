import { describe, expect, it } from "vitest";

import {
  annotationSeverityClass,
  buildAnalysisBoardComputerAnnotation,
  classifyAnalysisBoardComputerReviewLabel,
  computeAnalysisBoardReviewSummary,
  isAnalysisBoardBadReviewLabel,
  mergeAnalysisBoardComputerAnnotation,
  notationSeverityClass,
  stripAnalysisBoardComputerAnnotation,
} from "@/lib/analysis-board-review";
import {
  BLUNDER_WIN_DROP,
  INACCURACY_WIN_DROP,
  MISTAKE_WIN_DROP,
} from "@/lib/quick-play-feedback";

describe("analysis-board-review", () => {
  it("classifies computer review labels by best move and win drop", () => {
    expect(
      classifyAnalysisBoardComputerReviewLabel({ isBest: true, winDrop: 0 }),
    ).toBe("best");
    expect(
      classifyAnalysisBoardComputerReviewLabel({ isBest: false, winDrop: 2 }),
    ).toBe("good");
    expect(
      classifyAnalysisBoardComputerReviewLabel({
        isBest: false,
        winDrop: INACCURACY_WIN_DROP,
      }),
    ).toBe("inaccuracy");
    expect(
      classifyAnalysisBoardComputerReviewLabel({
        isBest: false,
        winDrop: MISTAKE_WIN_DROP,
      }),
    ).toBe("mistake");
    expect(
      classifyAnalysisBoardComputerReviewLabel({
        isBest: false,
        winDrop: BLUNDER_WIN_DROP,
      }),
    ).toBe("blunder");
    expect(isAnalysisBoardBadReviewLabel("good")).toBe(false);
    expect(isAnalysisBoardBadReviewLabel("mistake")).toBe(true);
  });

  it("merges and strips computer annotations", () => {
    expect(stripAnalysisBoardComputerAnnotation("Own note [CA] Best.")).toBe(
      "Own note",
    );
    expect(
      mergeAnalysisBoardComputerAnnotation(
        "Own note [CA] Best.",
        "[CA] Better was 1...c5.",
      ),
    ).toBe("Own note [CA] Better was 1...c5.");
  });

  it("builds computer annotation text with move prefix", () => {
    expect(
      buildAnalysisBoardComputerAnnotation({
        rootFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        ply: 2,
        label: "mistake",
        bestMoveSan: "c5",
      }),
    ).toBe("[CA] Mistake. Better was 1...c5.");
  });

  it("computes side review summary and severity classes", () => {
    const summary = computeAnalysisBoardReviewSummary({
      computerReviewByPly: {
        "1": {
          ply: 1,
          label: "best",
          cpLoss: 0,
          winDrop: 0,
          moveAccuracy: 100,
          winPercentBefore: 50,
          winPercentAfter: 50,
          bestMoveUci: "e2e4",
          bestMoveSan: "e4",
          depthBefore: 20,
          depthAfter: 20,
          source: "computer_v1",
        },
        "2": {
          ply: 2,
          label: "mistake",
          cpLoss: 84,
          winDrop: 12,
          moveAccuracy: 55,
          winPercentBefore: 50,
          winPercentAfter: 38,
          bestMoveUci: "c7c5",
          bestMoveSan: "c5",
          depthBefore: 20,
          depthAfter: 20,
          source: "computer_v1",
        },
      },
      mainlineFens: [
        "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      ],
      mainlineMoves: [
        { san: "e4", from: "e2", to: "e4" },
        { san: "e5", from: "e7", to: "e5" },
      ],
      rootFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    });

    expect(summary.total).toBe(2);
    expect(summary.white.best).toBe(1);
    expect(summary.black.mistake).toBe(1);
    expect(summary.black.averageCpLoss).toBe(84);
    expect(notationSeverityClass("mistake", false)).toContain(
      "bg-orange-500/20",
    );
    expect(
      annotationSeverityClass("mistake", "[CA] Better was 1...c5."),
    ).toContain("border-orange-300/35");
  });
});
