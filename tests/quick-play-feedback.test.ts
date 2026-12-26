import { describe, expect, it } from "vitest";
import {
  BLUNDER_WIN_DROP,
  INACCURACY_WIN_DROP,
  MISTAKE_WIN_DROP,
  buildMasterComparisonCopy,
  buildPuzzleAccuracyDiagnostics,
  buildMasterPerformanceCopy,
  formatMasterPerformanceBandLabel,
  buildQuickPlaySetSummary,
  calculateSessionTrend,
  classifySeverityFromWinDrop,
  computeMasterReferenceAccuracy,
  computeMasterReferenceAccuracyDiagnostics,
  computePuzzleAccuracy,
  compareSharedDecision,
  computeMoveAccuracy,
  computeWinPercentFromCp,
  enforceMasterComparableTier,
  applyCriticalOutcomeGuards,
  applyMasterReferenceAccuracyAdjustment,
  resolveMasterComparisonVerdict,
  severityToReviewColor,
  toNaturalDisplayName,
  type MoveAccuracyDetail,
  type QuickPlayPuzzleRecord,
  type SummaryTier,
} from "@/lib/quick-play-feedback";

describe("enforceMasterComparableTier", () => {
  it("keeps tiers unchanged when comparison mode is master_relative", () => {
    const tiers: SummaryTier[] = [
      "exact_match",
      "better_than_game",
      "acceptable",
      "slightly_worse",
      "significantly_worse",
    ];
    for (const tier of tiers) {
      expect(enforceMasterComparableTier(tier, "master_relative")).toBe(tier);
    }
  });

  it("suppresses exact/better claims in engine_only mode", () => {
    expect(enforceMasterComparableTier("exact_match", "engine_only")).toBe("acceptable");
    expect(enforceMasterComparableTier("better_than_game", "engine_only")).toBe("acceptable");
  });

  it("keeps weaker tiers unchanged in engine_only mode", () => {
    expect(enforceMasterComparableTier("acceptable", "engine_only")).toBe("acceptable");
    expect(enforceMasterComparableTier("slightly_worse", "engine_only")).toBe("slightly_worse");
    expect(enforceMasterComparableTier("significantly_worse", "engine_only")).toBe(
      "significantly_worse",
    );
  });

  it("keeps win-percent checkpoints in expected calibration range", () => {
    expect(computeWinPercentFromCp(0)).toBeGreaterThanOrEqual(49.9);
    expect(computeWinPercentFromCp(0)).toBeLessThanOrEqual(50.1);

    const cp100 = computeWinPercentFromCp(100);
    expect(cp100).toBeGreaterThanOrEqual(58);
    expect(cp100).toBeLessThanOrEqual(62);

    const cp300 = computeWinPercentFromCp(300);
    expect(cp300).toBeGreaterThanOrEqual(72);
    expect(cp300).toBeLessThanOrEqual(78);
  });

  it("keeps move-accuracy decay shape stable", () => {
    expect(computeMoveAccuracy(60, 60)).toBeGreaterThanOrEqual(99);
    expect(computeMoveAccuracy(60, 52)).toBeLessThan(75);
    expect(computeMoveAccuracy(60, 40)).toBeLessThan(50);
  });

  it("softens conversion losses when a decisive advantage is preserved", () => {
    const decisiveDropAccuracy = computeMoveAccuracy(
      computeWinPercentFromCp(1000),
      computeWinPercentFromCp(500),
    );
    expect(decisiveDropAccuracy).toBeGreaterThanOrEqual(85);

    const conversionMiss: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "Qf3",
        lossCp: 700,
        moveAccuracy: decisiveDropAccuracy,
        weight: 1,
        precisionDemandCp: 30,
        winPercentBefore: computeWinPercentFromCp(1000),
        winPercentAfter: computeWinPercentFromCp(500),
        winPercentBest: computeWinPercentFromCp(1000),
        winPercentLoss: computeWinPercentFromCp(1000) - computeWinPercentFromCp(500),
        winPercentAfterMaster: null,
        vsMasterWinDelta: null,
        isExactGameMove: false,
      },
    ];

    const accuracy = computePuzzleAccuracy(conversionMiss);
    expect(accuracy.capLevel).toBe("none");
    expect(accuracy.puzzleAccuracy).toBeGreaterThanOrEqual(85);
    expect(
      applyCriticalOutcomeGuards({
        candidateTier: "acceptable",
        moveDetails: conversionMiss,
        userCheckmated: false,
        opponentCheckmated: false,
      }),
    ).toBe("acceptable");
  });

  it("classifies trend as improving for monotonic improvement", () => {
    const trend = calculateSessionTrend(
      [60, 64, 68, 72, 75].map((puzzleAccuracy) => ({ puzzleAccuracy })),
    );
    expect(trend.direction).toBe("improving");
    expect(trend.magnitude).toBeGreaterThan(0);
  });

  it("classifies trend as declining for monotonic decline", () => {
    const trend = calculateSessionTrend(
      [82, 78, 74, 70, 67].map((puzzleAccuracy) => ({ puzzleAccuracy })),
    );
    expect(trend.direction).toBe("declining");
    expect(trend.magnitude).toBeLessThan(0);
  });

  it("avoids false strong trend on improve-then-regress sequences", () => {
    const trend = calculateSessionTrend(
      [60, 70, 78, 82, 76, 70, 64, 60].map((puzzleAccuracy) => ({ puzzleAccuracy })),
    );
    expect(trend.direction).toBe("stable");
    expect(Math.abs(trend.magnitude)).toBeLessThanOrEqual(2.5);
  });

  it("keeps compatibility trendDelta while exposing trend object", () => {
    const records: QuickPlayPuzzleRecord[] = [70, 72, 74, 76].map((accuracy, index) => ({
      positionId: `p-${index + 1}`,
      puzzleIndex: index + 1,
      tier: "acceptable",
      startCp: null,
      endCp: null,
      gapVsMasterCp: null,
      puzzleAccuracy: accuracy,
    }));
    const summary = buildQuickPlaySetSummary(records, 4);
    expect(summary.trend).toBeDefined();
    expect(summary.trendDelta).toBe(summary.trend?.magnitude);
  });

  it("formats natural display names for comma-separated names", () => {
    expect(toNaturalDisplayName("Morphy, Paul")).toBe("Paul Morphy");
    expect(toNaturalDisplayName("De Riviere, Jules Arnous")).toBe("Jules Arnous De Riviere");
    expect(toNaturalDisplayName("Magnus Carlsen")).toBe("Magnus Carlsen");
  });

  it("classifies severity tiers from win-percent drop thresholds", () => {
    expect(classifySeverityFromWinDrop(0)).toBe("neutral");
    expect(classifySeverityFromWinDrop(INACCURACY_WIN_DROP - 0.1)).toBe("neutral");
    expect(classifySeverityFromWinDrop(INACCURACY_WIN_DROP)).toBe("inaccuracy");
    expect(classifySeverityFromWinDrop(MISTAKE_WIN_DROP)).toBe("mistake");
    expect(classifySeverityFromWinDrop(BLUNDER_WIN_DROP)).toBe("blunder");
  });

  it("maps severity to review color tones", () => {
    expect(severityToReviewColor("neutral")).toBe("neutral");
    expect(severityToReviewColor("inaccuracy")).toBe("yellow");
    expect(severityToReviewColor("mistake")).toBe("orange");
    expect(severityToReviewColor("blunder")).toBe("red");
  });

  it("resolves master-comparison verdict with a symmetric two-point threshold", () => {
    expect(
      resolveMasterComparisonVerdict({
        userAccuracy: 90,
        masterAccuracy: 88,
        fallbackTier: "acceptable",
      }),
    ).toBe("better");

    expect(
      resolveMasterComparisonVerdict({
        userAccuracy: 60,
        masterAccuracy: 55,
        fallbackTier: "acceptable",
      }),
    ).toBe("better");

    expect(
      resolveMasterComparisonVerdict({
        userAccuracy: 72,
        masterAccuracy: 79,
        fallbackTier: "acceptable",
      }),
    ).toBe("worse");

    expect(
      resolveMasterComparisonVerdict({
        userAccuracy: 91,
        masterAccuracy: 99,
        fallbackTier: "slightly_worse",
      }),
    ).toBe("worse");

    expect(
      resolveMasterComparisonVerdict({
        userAccuracy: 75,
        masterAccuracy: 79,
        fallbackTier: "acceptable",
      }),
    ).toBe("worse");
  });

  it("never returns worse when user accuracy is higher than master accuracy", () => {
    expect(
      resolveMasterComparisonVerdict({
        userAccuracy: 90,
        masterAccuracy: 74,
        fallbackTier: "acceptable",
        gapVsMasterCp: -250,
      }),
    ).toBe("better");
  });

  it("withholds a comparison when the reference is unavailable", () => {
    for (const fallbackTier of ["better_than_game", "acceptable", "significantly_worse", "exact_match"] as const) {
      expect(resolveMasterComparisonVerdict({ userAccuracy: 82, masterAccuracy: null, fallbackTier })).toBe("unavailable");
    }
  });

  it("compares only the first different move and requires complete evidence", () => {
    const move = { ply: 1, san: "e4", lossCp: 0, moveAccuracy: 100, weight: 1,
      precisionDemandCp: 0, winPercentBefore: 50, winPercentAfter: 50, winPercentBest: 50,
      winPercentLoss: 0, winPercentAfterMaster: 50, vsMasterWinDelta: 0, isExactGameMove: true };
    const fork = { ...move, ply: 2, isExactGameMove: false, winPercentAfterMaster: 44 };
    expect(compareSharedDecision([move], 1).verdict).toBe("matched");
    expect(compareSharedDecision([move, fork], 3).verdict).toBe("unavailable");
    expect(compareSharedDecision([move, { ...fork, winPercentAfterMaster: null }], 2).verdict).toBe("unavailable");
    expect(compareSharedDecision([move, fork, { ...fork, ply: 3, moveAccuracy: 0 }], 3))
      .toMatchObject({ verdict: "better", ply: 2 });
    for (const delta of [-1.9, 0, 1.9]) {
      expect(resolveMasterComparisonVerdict({ userAccuracy: 80 + delta, masterAccuracy: 80,
        fallbackTier: "acceptable" })).toBe("similar");
    }
  });

  it("builds direct master-comparison copy", () => {
    const better = buildMasterComparisonCopy({
      verdict: "better",
      userName: "You",
      masterName: "Siegbert Tarrasch",
      userAccuracy: 88,
      masterAccuracy: 70,
    });
    expect(better.headline).toContain("played better than");
    expect(better.detail).toContain("88.0%");
    expect(better.detail).toContain("70.0%");
  });

  it("does not duplicate confidence messaging in detail copy", () => {
    const medium = buildMasterComparisonCopy({
      verdict: "similar",
      userName: "You",
      masterName: "Siegbert Tarrasch",
      userAccuracy: 81,
      masterAccuracy: 79,
      masterReferenceConfidence: "medium",
    });
    expect(medium.detail).not.toContain("Reference confidence");

    const low = buildMasterComparisonCopy({
      verdict: "worse",
      userName: "You",
      masterName: "Capablanca",
      userAccuracy: 73,
      masterAccuracy: 79,
      masterReferenceConfidence: "low",
    });
    expect(low.detail).not.toContain("Reference confidence");
  });

  it("keeps better verdict praise when both lines are low quality", () => {
    const betterLowQuality = buildMasterComparisonCopy({
      verdict: "better",
      userName: "You",
      masterName: "Siegbert Tarrasch",
      userAccuracy: 60,
      masterAccuracy: 55,
    });
    expect(betterLowQuality.headline).toContain("played better than");
    expect(betterLowQuality.detail).toContain("low-quality");
  });

  it("uses worse verdict copy when evaluation is materially weaker", () => {
    const weaker = buildMasterComparisonCopy({
      verdict: "worse",
      userName: "You",
      masterName: "Capablanca",
      userAccuracy: 90,
      masterAccuracy: 74,
    });
    expect(weaker.headline).toContain("weaker");
    expect(weaker.detail).toContain("90.0%");
    expect(weaker.detail).toContain("74.0%");
  });

  it("uses concrete unavailable reasons in master comparison copy", () => {
    const unavailable = buildMasterComparisonCopy({
      verdict: "similar",
      userName: "You",
      masterName: "Siegbert Tarrasch",
      userAccuracy: 82,
      masterAccuracy: null,
      masterReferenceStatus: "unavailable",
      unavailableReason: "Master line data is missing for this puzzle.",
    });
    expect(unavailable.detail).toContain("Master line data is missing for this puzzle.");
  });

  it("shows an analyzing headline when game reference status is calculating", () => {
    const calculating = buildMasterComparisonCopy({
      verdict: "similar",
      userName: "You",
      masterName: "Capablanca",
      userAccuracy: null,
      masterAccuracy: null,
      masterReferenceStatus: "calculating",
    });
    expect(calculating.headline).toContain("Analyzing game reference...");
    expect(calculating.detail).toContain("calculating from the original game line");
  });

  it("keeps verdict copy when a direct master estimate exists during canonical refinement", () => {
    const refining = buildMasterComparisonCopy({
      verdict: "better",
      userName: "You",
      masterName: "Capablanca",
      userAccuracy: 84,
      masterAccuracy: 78,
      masterReferenceStatus: "calculating",
    });
    expect(refining.headline).toContain("played better than");
    expect(refining.headline).not.toContain("Analyzing master reference");
  });

  it("uses supportive copy when high-accuracy grace applies", () => {
    const supportive = buildMasterComparisonCopy({
      verdict: "similar",
      userName: "You",
      masterName: "Siegbert Tarrasch",
      userAccuracy: 91,
      masterAccuracy: 99,
    });
    expect(supportive.headline).toContain("strong too");
    expect(supportive.detail).toContain("above 85% accuracy");
  });

  it("builds master-performance bands and unknown fallback", () => {
    expect(
      buildMasterPerformanceCopy({ masterName: "Lasker", masterAccuracy: 91 }).band,
    ).toBe("strong");
    expect(
      buildMasterPerformanceCopy({ masterName: "Lasker", masterAccuracy: 74 }).band,
    ).toBe("solid");
    expect(
      buildMasterPerformanceCopy({ masterName: "Lasker", masterAccuracy: 62 }).band,
    ).toBe("shaky");
    expect(
      buildMasterPerformanceCopy({ masterName: "Lasker", masterAccuracy: null }).band,
    ).toBe("unknown");
  });

  it("formats short master-performance labels for summary boxes", () => {
    expect(
      formatMasterPerformanceBandLabel({ masterAccuracy: 91, masterReferenceStatus: "ready" }),
    ).toBe("Strong");
    expect(
      formatMasterPerformanceBandLabel({ masterAccuracy: 74, masterReferenceStatus: "ready" }),
    ).toBe("Solid");
    expect(
      formatMasterPerformanceBandLabel({ masterAccuracy: 62, masterReferenceStatus: "ready" }),
    ).toBe("Shaky");
    expect(
      formatMasterPerformanceBandLabel({
        masterAccuracy: null,
        masterReferenceStatus: "calculating",
      }),
    ).toBe("Checking...");
    expect(
      formatMasterPerformanceBandLabel({
        masterAccuracy: null,
        masterReferenceStatus: "unavailable",
      }),
    ).toBe("Unavailable");
  });

  it("computes master reference accuracy from comparable move details", () => {
    const details: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "e4",
        lossCp: 0,
        moveAccuracy: 91,
        weight: 1,
        precisionDemandCp: 40,
        winPercentBefore: 60,
        winPercentAfter: 58,
        winPercentBest: 61,
        winPercentLoss: 3,
        winPercentAfterMaster: 59,
        vsMasterWinDelta: -1,
        isExactGameMove: false,
      },
      {
        ply: 2,
        san: "Nf3",
        lossCp: 0,
        moveAccuracy: 89,
        weight: 2,
        precisionDemandCp: 50,
        winPercentBefore: 59,
        winPercentAfter: 57,
        winPercentBest: 60,
        winPercentLoss: 3,
        winPercentAfterMaster: 58,
        vsMasterWinDelta: -1,
        isExactGameMove: false,
      },
    ];

    const masterAccuracy = computeMasterReferenceAccuracy(details);
    expect(masterAccuracy).not.toBeNull();
    expect(masterAccuracy).toBeGreaterThan(90);
  });

  it("requires at least two comparable moves for master reference accuracy", () => {
    const details: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "e4",
        lossCp: 0,
        moveAccuracy: 92,
        weight: 1,
        precisionDemandCp: 40,
        winPercentBefore: 60,
        winPercentAfter: 59,
        winPercentBest: 60,
        winPercentLoss: 1,
        winPercentAfterMaster: 59,
        vsMasterWinDelta: 0,
        isExactGameMove: false,
      },
    ];
    expect(computeMasterReferenceAccuracy(details)).toBeNull();
  });

  it("matches user puzzle accuracy when the sequence exactly matches master outcomes", () => {
    const move1Accuracy = computeMoveAccuracy(71, 69.5);
    const move2Accuracy = computeMoveAccuracy(69.5, 69.1);
    const move3Accuracy = computeMoveAccuracy(69.1, 68.6);
    const details: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "Rc4",
        lossCp: 3,
        moveAccuracy: move1Accuracy,
        weight: 1.1,
        precisionDemandCp: 18,
        winPercentBefore: 71,
        winPercentAfter: 69.5,
        winPercentBest: 70.2,
        winPercentLoss: 0.7,
        winPercentAfterMaster: 69.5,
        vsMasterWinDelta: 0,
        isExactGameMove: true,
      },
      {
        ply: 2,
        san: "Kxe7",
        lossCp: 0,
        moveAccuracy: move2Accuracy,
        weight: 1.4,
        precisionDemandCp: 35,
        winPercentBefore: 69.5,
        winPercentAfter: 69.1,
        winPercentBest: 69.1,
        winPercentLoss: 0,
        winPercentAfterMaster: 69.1,
        vsMasterWinDelta: 0,
        isExactGameMove: true,
      },
      {
        ply: 3,
        san: "h6",
        lossCp: 1,
        moveAccuracy: move3Accuracy,
        weight: 1.2,
        precisionDemandCp: 24,
        winPercentBefore: 69.1,
        winPercentAfter: 68.6,
        winPercentBest: 68.7,
        winPercentLoss: 0.1,
        winPercentAfterMaster: 68.6,
        vsMasterWinDelta: 0,
        isExactGameMove: true,
      },
    ];

    const userAccuracy = computePuzzleAccuracy(details).puzzleAccuracy;
    const masterAccuracy = computeMasterReferenceAccuracy(details);

    expect(masterAccuracy).toBe(userAccuracy);
  });

  it("applies master reference adjustment guards around candidate tiers", () => {
    expect(
      applyMasterReferenceAccuracyAdjustment({
        candidateTier: "better_than_game",
        userReferenceAccuracy: 58,
        masterReferenceAccuracy: 55,
      }),
    ).toBe("acceptable");

    expect(
      applyMasterReferenceAccuracyAdjustment({
        candidateTier: "acceptable",
        userReferenceAccuracy: 81,
        masterReferenceAccuracy: 74,
      }),
    ).toBe("better_than_game");

    expect(
      applyMasterReferenceAccuracyAdjustment({
        candidateTier: "acceptable",
        userReferenceAccuracy: 68,
        masterReferenceAccuracy: 77,
      }),
    ).toBe("slightly_worse");

    expect(
      applyMasterReferenceAccuracyAdjustment({
        candidateTier: "slightly_worse",
        userReferenceAccuracy: 91,
        masterReferenceAccuracy: 99,
      }),
    ).toBe("acceptable");

    expect(
      applyMasterReferenceAccuracyAdjustment({
        candidateTier: "exact_match",
        userReferenceAccuracy: 50,
        masterReferenceAccuracy: 90,
      }),
    ).toBe("exact_match");
  });

  it("uses move scores directly across both former cap thresholds", () => {
    const catastrophic: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "Qh5",
        lossCp: 520,
        moveAccuracy: 88,
        weight: 1,
        precisionDemandCp: 30,
        winPercentBefore: 72,
        winPercentAfter: 45,
        winPercentBest: 74,
        winPercentLoss: 27,
        winPercentAfterMaster: null,
        vsMasterWinDelta: null,
        isExactGameMove: false,
      },
    ];
    const major: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "Qh5",
        lossCp: 320,
        moveAccuracy: 86,
        weight: 1,
        precisionDemandCp: 30,
        winPercentBefore: 70,
        winPercentAfter: 58,
        winPercentBest: 70,
        winPercentLoss: 12,
        winPercentAfterMaster: null,
        vsMasterWinDelta: null,
        isExactGameMove: false,
      },
    ];
    const stable: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "Nf3",
        lossCp: 22,
        moveAccuracy: 92,
        weight: 1,
        precisionDemandCp: 18,
        winPercentBefore: 62,
        winPercentAfter: 59,
        winPercentBest: 61,
        winPercentLoss: 2,
        winPercentAfterMaster: 60,
        vsMasterWinDelta: -1,
        isExactGameMove: false,
      },
    ];

    expect(computePuzzleAccuracy(catastrophic).puzzleAccuracy).toBe(88);
    expect(computePuzzleAccuracy(major).puzzleAccuracy).toBe(86);
    expect(computePuzzleAccuracy(stable).puzzleAccuracy).toBeGreaterThan(74);
  });

  it("reports the same raw and final accuracy after a blunder", () => {
    const catastrophic: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "Qh5",
        lossCp: 510,
        moveAccuracy: 87,
        weight: 1,
        precisionDemandCp: 30,
        winPercentBefore: 72,
        winPercentAfter: 44,
        winPercentBest: 74,
        winPercentLoss: 28,
        winPercentAfterMaster: null,
        vsMasterWinDelta: null,
        isExactGameMove: false,
      },
    ];
    const result = computePuzzleAccuracy(catastrophic);
    const diagnostics = buildPuzzleAccuracyDiagnostics(result);
    expect(diagnostics.capLevel).toBe("none");
    expect(diagnostics.capCeiling).toBeNull();
    expect(diagnostics.finalPuzzleAccuracy).toBe(87);
    expect(diagnostics.moveBreakdown[0]?.san).toBe("Qh5");
  });

  it("returns master-reference diagnostics with comparable-move count", () => {
    const details: MoveAccuracyDetail[] = [
      {
        ply: 1,
        san: "e4",
        lossCp: 0,
        moveAccuracy: 91,
        weight: 1,
        precisionDemandCp: 40,
        winPercentBefore: 60,
        winPercentAfter: 58,
        winPercentBest: 61,
        winPercentLoss: 3,
        winPercentAfterMaster: 59,
        vsMasterWinDelta: -1,
        isExactGameMove: false,
      },
      {
        ply: 2,
        san: "Nf3",
        lossCp: 0,
        moveAccuracy: 89,
        weight: 1,
        precisionDemandCp: 40,
        winPercentBefore: 59,
        winPercentAfter: 57,
        winPercentBest: 60,
        winPercentLoss: 3,
        winPercentAfterMaster: 58,
        vsMasterWinDelta: -1,
        isExactGameMove: false,
      },
    ];

    const diagnostics = computeMasterReferenceAccuracyDiagnostics(details);
    expect(diagnostics.accuracy).not.toBeNull();
    expect(diagnostics.comparableMoveCount).toBe(2);
    expect(diagnostics.diagnostics?.finalPuzzleAccuracy).toBe(diagnostics.accuracy);
  });
});


it("weights each decision equally regardless of where a single error occurs", () => {
  const scores = [0, 1, 2, 3].map((errorIndex) =>
    computePuzzleAccuracy([0, 1, 2, 3].map((index) => ({
      ply: index + 1, san: "e4", weight: 1, precisionDemandCp: 0,
      winPercentAfterMaster: null, vsMasterWinDelta: null, isExactGameMove: false,
      winPercentBefore: 50, winPercentBest: 50, winPercentAfter: index === errorIndex ? 42 : 50,
      lossCp: index === errorIndex ? 88 : 0, winPercentLoss: index === errorIndex ? 8 : 0,
      moveAccuracy: index === errorIndex ? 70.7 : 100,
    }))).puzzleAccuracy);
  expect(new Set(scores).size).toBe(1);
});

it("credits sound follow-up moves after a large loss without erasing that loss", () => {
  const moves = [34, 50, 50, 50].map((after, index) => ({
    ply: index + 1, san: "Nf3", weight: 1, precisionDemandCp: 0,
    winPercentAfterMaster: null, vsMasterWinDelta: null, isExactGameMove: false,
    winPercentBefore: 50, winPercentBest: 50, winPercentAfter: after,
    lossCp: index === 0 ? 180 : 0, winPercentLoss: 50 - after,
    moveAccuracy: computeMoveAccuracy(50, after),
  }));
  const result = computePuzzleAccuracy(moves);
  expect(result.puzzleAccuracy).toBeGreaterThan(74);
  expect(result.puzzleAccuracy).toBeLessThan(100);
  expect(result.puzzleAccuracy).toBe(result.rawPuzzleAccuracy);
  expect(result.puzzleAccuracy).toBeGreaterThan(computePuzzleAccuracy(moves.slice(0, 2)).puzzleAccuracy);
});
