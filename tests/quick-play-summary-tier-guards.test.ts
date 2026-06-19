import { describe, expect, it } from "vitest";
import {
  applyCriticalOutcomeGuards,
  type MoveAccuracyDetail,
  type SummaryTier,
} from "@/lib/quick-play-feedback";

function makeMoveDetail(params?: Partial<MoveAccuracyDetail>): MoveAccuracyDetail {
  return {
    ply: 1,
    san: "Qe2",
    bestMoveSan: "Qe2",
    bestMoveUci: "d1e2",
    masterMoveSan: "Qe2",
    masterMoveUci: "d1e2",
    lossCp: 0,
    moveAccuracy: 100,
    weight: 1,
    precisionDemandCp: 0,
    winPercentBefore: 50,
    winPercentAfter: 50,
    winPercentBest: 50,
    winPercentLoss: 0,
    winPercentAfterMaster: 50,
    vsMasterWinDelta: 0,
    isExactGameMove: true,
    ...params,
  };
}

function guardedTier(params: {
  candidateTier: SummaryTier;
  details?: MoveAccuracyDetail[];
  userCheckmated?: boolean;
  opponentCheckmated?: boolean;
}): SummaryTier {
  return applyCriticalOutcomeGuards({
    candidateTier: params.candidateTier,
    moveDetails: params.details ?? [],
    userCheckmated: params.userCheckmated ?? false,
    opponentCheckmated: params.opponentCheckmated ?? false,
  });
}

describe("quick play summary tier guards", () => {
  it("forces significantly_worse when user is checkmated", () => {
    const tier = guardedTier({
      candidateTier: "acceptable",
      userCheckmated: true,
    });
    expect(tier).toBe("significantly_worse");
  });

  it("forces significantly_worse on catastrophic tactical loss", () => {
    const tier = guardedTier({
      candidateTier: "acceptable",
      details: [makeMoveDetail({ lossCp: 520, winPercentLoss: 26, isExactGameMove: false })],
    });
    expect(tier).toBe("significantly_worse");
  });

  it("caps tiers to slightly_worse on major blunder losses", () => {
    const tier = guardedTier({
      candidateTier: "better_than_game",
      details: [makeMoveDetail({ lossCp: 320, winPercentLoss: 16, isExactGameMove: false })],
    });
    expect(tier).toBe("slightly_worse");
  });

  it("floors to better_than_game when opponent is checkmated", () => {
    const tier = guardedTier({
      candidateTier: "acceptable",
      opponentCheckmated: true,
    });
    expect(tier).toBe("better_than_game");
  });

  it("keeps exact_match unchanged for opponent-checkmated lines", () => {
    const tier = guardedTier({
      candidateTier: "exact_match",
      opponentCheckmated: true,
    });
    expect(tier).toBe("exact_match");
  });
});

