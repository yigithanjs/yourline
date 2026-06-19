import { describe, expect, it } from "vitest";
import {
  createStockfishReliabilityDiagnostics,
  resolveSearchOwnershipMatch,
} from "@/lib/stockfish-reliability";
import { createQuickPlaySummarySnapshot } from "@/lib/quick-play-summary-snapshot";
import { computeLessonStarsFromAccuracy } from "@/lib/training-path-progress";

describe("stockfish ownership guard", () => {
  it("rejects stale ownership and increments diagnostics", () => {
    const diagnostics = createStockfishReliabilityDiagnostics();
    const matched = resolveSearchOwnershipMatch({
      activeSearchId: "search_a",
      expectedSearchId: "search_b",
      diagnostics,
    });
    expect(matched).toBe(false);
    expect(diagnostics.staleLineRejectCount).toBe(1);
  });

  it("accepts matching ownership without incrementing diagnostics", () => {
    const diagnostics = createStockfishReliabilityDiagnostics();
    const matched = resolveSearchOwnershipMatch({
      activeSearchId: "search_a",
      expectedSearchId: "search_a",
      diagnostics,
    });
    expect(matched).toBe(true);
    expect(diagnostics.staleLineRejectCount).toBe(0);
  });
});

describe("quick play summary snapshot determinism", () => {
  const detail = {
    ply: 1,
    san: "e4",
    bestMoveSan: "e4",
    bestMoveUci: "e2e4",
    masterMoveSan: "e4",
    masterMoveUci: "e2e4",
    lossCp: 12,
    moveAccuracy: 92.5,
    weight: 1.2,
    precisionDemandCp: 48,
    winPercentBefore: 56.2,
    winPercentAfter: 54.8,
    winPercentBest: 56.3,
    winPercentLoss: 1.5,
    winPercentAfterMaster: 55.1,
    vsMasterWinDelta: -0.3,
    isExactGameMove: true,
  } as const;

  it("produces identical deterministic keys for identical inputs", () => {
    const input = {
      positionId: "pos_1",
      puzzleIndex: 3,
      endedEarly: false,
      userMovesUci: ["e2e4", "e7e5"],
      moveDetails: [detail],
      puzzleAccuracy: {
        puzzleAccuracy: 84.4,
        rawPuzzleAccuracy: 84.4,
        capLevel: "none" as const,
        capCeiling: null,
        weightedLossCp: 12,
        moveDetails: [detail],
      },
      startCp: 120,
      endCp: 96,
      deltaCp: -24,
      masterDeltaCp: -18,
      gapVsMasterCp: -6,
      tier: "acceptable" as const,
      comparisonMode: "master_relative" as const,
      terminalOutcome: "none" as const,
      masterReferenceAccuracy: 88.2,
      masterReferenceComparableMoveCount: 3,
      masterReferenceStatus: "ready" as const,
      masterReferenceUnavailableReason: null,
    };

    const first = createQuickPlaySummarySnapshot(input);
    const second = createQuickPlaySummarySnapshot(input);
    expect(first.determinismKey).toBe(second.determinismKey);
    expect(first.tier).toBe(second.tier);
    expect(first.puzzleAccuracy?.puzzleAccuracy).toBe(second.puzzleAccuracy?.puzzleAccuracy);
    expect(first.masterReferenceAccuracy).toBe(88.2);
    expect(first.masterReferenceComparableMoveCount).toBe(3);
    expect(first.masterReferenceStatus).toBe("ready");
    expect(computeLessonStarsFromAccuracy(first.puzzleAccuracy?.puzzleAccuracy ?? 0)).toBe(
      computeLessonStarsFromAccuracy(second.puzzleAccuracy?.puzzleAccuracy ?? 0),
    );
  });

  it("includes frozen master reference fields in the determinism key", () => {
    const baseInput = {
      positionId: "pos_1",
      puzzleIndex: 3,
      endedEarly: false,
      userMovesUci: ["e2e4", "e7e5"],
      moveDetails: [detail],
      puzzleAccuracy: {
        puzzleAccuracy: 84.4,
        rawPuzzleAccuracy: 84.4,
        capLevel: "none" as const,
        capCeiling: null,
        weightedLossCp: 12,
        moveDetails: [detail],
      },
      startCp: 120,
      endCp: 96,
      deltaCp: -24,
      masterDeltaCp: -18,
      gapVsMasterCp: -6,
      tier: "acceptable" as const,
      comparisonMode: "master_relative" as const,
      terminalOutcome: "none" as const,
      masterReferenceComparableMoveCount: 3,
      masterReferenceStatus: "ready" as const,
      masterReferenceUnavailableReason: null,
    };

    const first = createQuickPlaySummarySnapshot({
      ...baseInput,
      masterReferenceAccuracy: 88.2,
    });
    const second = createQuickPlaySummarySnapshot({
      ...baseInput,
      masterReferenceAccuracy: 92.6,
    });

    expect(first.determinismKey).not.toBe(second.determinismKey);
  });

  it("freezes summary data so phase-1 results cannot be mutated later", () => {
    const snapshot = createQuickPlaySummarySnapshot({
      positionId: "pos_2",
      puzzleIndex: 2,
      endedEarly: true,
      userMovesUci: ["c2c4"],
      moveDetails: [detail],
      puzzleAccuracy: null,
      startCp: 250,
      endCp: -300,
      deltaCp: -550,
      masterDeltaCp: -520,
      gapVsMasterCp: -30,
      tier: "slightly_worse",
      comparisonMode: "engine_only",
      terminalOutcome: "user_checkmated",
      masterReferenceAccuracy: null,
      masterReferenceComparableMoveCount: 0,
      masterReferenceStatus: "unavailable",
      masterReferenceUnavailableReason: "Master line is too short to compute stable reference accuracy.",
    });

    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.userMovesUci)).toBe(true);
    expect(Object.isFrozen(snapshot.moveDetails)).toBe(true);
    expect(() => {
      (snapshot.userMovesUci as string[]).push("g1f3");
    }).toThrow();
  });
});
