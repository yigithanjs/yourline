import { describe, expect, it } from "vitest";
import { summarizeSessionTiming } from "@/lib/training-timing";

describe("training timing summary", () => {
  it("aggregates average think time and rates", () => {
    const summary = summarizeSessionTiming([
      {
        positionId: "p1",
        puzzleIndex: 1,
        thinkTimesMs: [3000, 12000, 25000],
        moveDetails: [
          {
            ply: 1,
            san: "e4",
            lossCp: 20,
            moveAccuracy: 90,
            weight: 1,
            precisionDemandCp: 30,
            winPercentBefore: 50,
            winPercentAfter: 49,
            winPercentBest: 50,
            winPercentLoss: 1,
            winPercentAfterMaster: 49,
            vsMasterWinDelta: 0,
            isExactGameMove: false,
          },
          {
            ply: 2,
            san: "Nf3",
            lossCp: 180,
            moveAccuracy: 55,
            weight: 1,
            precisionDemandCp: 80,
            winPercentBefore: 48,
            winPercentAfter: 36,
            winPercentBest: 50,
            winPercentLoss: 12,
            winPercentAfterMaster: 45,
            vsMasterWinDelta: -9,
            isExactGameMove: false,
          },
          {
            ply: 3,
            san: "Bb5",
            lossCp: 40,
            moveAccuracy: 80,
            weight: 1,
            precisionDemandCp: 50,
            winPercentBefore: 36,
            winPercentAfter: 33,
            winPercentBest: 37,
            winPercentLoss: 4,
            winPercentAfterMaster: 35,
            vsMasterWinDelta: -2,
            isExactGameMove: false,
          },
        ],
      },
    ]);

    expect(summary).not.toBeNull();
    expect(summary?.sampleCount).toBe(3);
    expect(summary?.averageThinkTimeMs).toBeCloseTo(13333, -1);
    expect(summary?.fastMoveRate).toBeGreaterThan(30);
    expect(summary?.slowMoveRate).toBeGreaterThan(30);
    expect(summary?.fastMistakeRate).toBe(0);
  });
});
