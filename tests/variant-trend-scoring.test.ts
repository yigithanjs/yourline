import { describe, expect, it } from "vitest";

import {
  classifyVariantTrendState,
  compareVariantTrendLines,
  isVariantTrendDecisionContradictory,
  scoreVariantTrendLine,
  shouldVerifyVariantTrendDecision,
  type VariantTrendScoringPolicy,
} from "@/lib/variants/variant-trend-scoring";

const policy: VariantTrendScoringPolicy = {
  advantageCp: 600,
  declineSoftCp: 250,
  declineStrongCp: 500,
  forcedLossStatePenalty: 4,
  hysteresisCp: 100,
  momentumModerateAdjustment: 8,
  momentumModerateCp: 150,
  momentumStrongAdjustment: 15,
  momentumStrongCp: 400,
  outplayMargin: 6,
  scoringDepth: 10,
  severeStatePenalty: 3,
  slightAdvantageCp: 150,
  verificationDepth: 12,
};

const cp = (scoreCp: number) => ({ mateIn: null, scoreCp });
const mate = (mateIn: number) => ({ mateIn, scoreCp: null });

describe("shared variant trend scoring", () => {
  it("classifies Crazyhouse buckets from the trainee perspective", () => {
    expect(classifyVariantTrendState(cp(-700), policy)).toBe("severe_disadvantage");
    expect(classifyVariantTrendState(cp(-300), policy)).toBe("under_pressure");
    expect(classifyVariantTrendState(cp(0), policy)).toBe("unclear");
    expect(classifyVariantTrendState(cp(300), policy)).toBe("initiative");
    expect(classifyVariantTrendState(cp(700), policy)).toBe("dominant");
    expect(classifyVariantTrendState(mate(-3), policy)).toBe("forced_loss");
    expect(classifyVariantTrendState(mate(2), policy)).toBe("forced_mate");
  });

  it("uses hysteresis near bucket boundaries", () => {
    expect(classifyVariantTrendState(cp(180), policy, "unclear")).toBe("unclear");
    expect(classifyVariantTrendState(cp(260), policy, "unclear")).toBe("initiative");
    expect(classifyVariantTrendState(cp(120), policy, "initiative")).toBe("initiative");
    expect(classifyVariantTrendState(cp(40), policy, "initiative")).toBe("unclear");
  });

  it("rewards maintained or improved states and penalizes sustained collapses", () => {
    const held = scoreVariantTrendLine([
      { before: cp(250), after: cp(330) },
      { before: cp(300), after: cp(700) },
      { before: cp(650), after: mate(3) },
    ], policy);
    const collapsed = scoreVariantTrendLine([
      { before: cp(250), after: cp(-700) },
      { before: cp(-650), after: mate(-2) },
    ], policy);

    expect(held?.score).toBe(95);
    expect(held?.favorableTransitions).toBeGreaterThan(0);
    expect(collapsed?.score).toBeLessThan(25);
    expect(collapsed?.collapseCount).toBe(2);
  });

  it("scores maintained ordinary states equally, then applies a modest resilience penalty", () => {
    const heldSevereDisadvantage = scoreVariantTrendLine([
      { before: cp(-800), after: cp(-750) },
      { before: cp(-720), after: cp(-700) },
    ], policy);
    const heldInitiative = scoreVariantTrendLine([
      { before: cp(300), after: cp(350) },
      { before: cp(320), after: cp(380) },
    ], policy);

    expect(heldSevereDisadvantage?.maintainedTransitions).toBe(2);
    expect(heldInitiative?.maintainedTransitions).toBe(2);
    expect(heldSevereDisadvantage?.score).toBe(86);
    expect(heldInitiative?.score).toBe(92);
    expect(heldSevereDisadvantage?.severeStateCount).toBe(2);
    expect(heldSevereDisadvantage?.resiliencePenalty).toBe(6);
  });

  it("distinguishes two losing paths by severe-state exposure", () => {
    const severePath = scoreVariantTrendLine([
      { before: cp(-200), after: cp(-1000) },
      { before: cp(-1000), after: cp(-2500) },
      { before: cp(-2500), after: cp(-900) },
      { before: cp(-900), after: cp(-900) },
    ], policy);
    const resilientPath = scoreVariantTrendLine([
      { before: cp(-200), after: cp(-400) },
      { before: cp(-400), after: cp(-100) },
      { before: cp(-100), after: cp(-500) },
      { before: cp(-500), after: cp(-500) },
    ], policy);

    expect(severePath?.severeStateCount).toBe(4);
    expect(resilientPath?.severeStateCount).toBe(0);
    expect(resilientPath?.score).toBeGreaterThan(severePath?.score ?? 100);
  });

  it("records missed forced-mate opportunities and does not recount preserved forced loss as collapse", () => {
    const missedMate = scoreVariantTrendLine([
      { before: mate(2), after: cp(-300) },
      { before: mate(-3), after: mate(-2) },
    ], policy);

    expect(missedMate?.missedOpportunityCount).toBe(1);
    expect(missedMate?.collapseCount).toBe(1);
    expect(missedMate?.forcedLossStateCount).toBe(1);
  });

  it("forgives a longer mate sequence when forced mate returns", () => {
    const recoveredMate = scoreVariantTrendLine([
      { before: mate(2), after: cp(300) },
      { before: cp(300), after: mate(5) },
    ], policy);

    expect(recoveredMate?.missedOpportunityCount).toBe(0);
    expect(recoveredMate?.unfavorableTransitions).toBe(0);
    expect(recoveredMate?.collapseCount).toBe(0);
    expect(recoveredMate?.score).toBe(100);
  });

  it("keeps strong partial credit when a shallow mate becomes a dominant position", () => {
    const retainedWinningPressure = scoreVariantTrendLine([
      { before: mate(5), after: cp(3200) },
      { before: mate(7), after: cp(2200) },
      { before: mate(4), after: cp(1800) },
      { before: mate(6), after: cp(1400) },
    ], policy);

    expect(retainedWinningPressure?.handlingScore).toBe(60);
    expect(retainedWinningPressure?.qualityBonus).toBe(16);
    expect(retainedWinningPressure?.score).toBe(76);
    expect(retainedWinningPressure?.maintainedTransitions).toBe(4);
    expect(retainedWinningPressure?.unfavorableTransitions).toBe(0);
    expect(retainedWinningPressure?.missedOpportunityCount).toBe(0);
  });

  it("forgives a lost shorter mate when the line ends with a win", () => {
    const completedMate = scoreVariantTrendLine(
      [{ before: mate(2), after: cp(300) }],
      policy,
      { completedWinSource: "trainee" },
    );

    expect(completedMate?.missedOpportunityCount).toBe(0);
    expect(completedMate?.unfavorableTransitions).toBe(0);
    expect(completedMate?.collapseCount).toBe(0);
    expect(completedMate?.score).toBe(100);
  });

  it("only partially forgives a mate recovered through the opponent reply", () => {
    const opponentAssisted = scoreVariantTrendLine([
      { before: mate(2), after: cp(300) },
      { before: mate(4), after: mate(3) },
    ], policy);

    expect(opponentAssisted?.missedOpportunityCount).toBe(0);
    expect(opponentAssisted?.opponentAssistedMateRecoveryCount).toBe(1);
    expect(opponentAssisted?.score).toBe(66);
  });

  it("only partially forgives a terminal win delivered by the opponent", () => {
    const opponentAssisted = scoreVariantTrendLine(
      [{ before: mate(2), after: cp(300) }],
      policy,
      { completedWinSource: "opponent" },
    );

    expect(opponentAssisted?.missedOpportunityCount).toBe(0);
    expect(opponentAssisted?.opponentAssistedMateRecoveryCount).toBe(1);
    expect(opponentAssisted?.score).toBe(32);
  });

  it("requests deeper verification only for forced states and large state swings", () => {
    expect(
      shouldVerifyVariantTrendDecision({ before: cp(0), after: cp(-700) }, policy),
    ).toBe(true);
    expect(
      shouldVerifyVariantTrendDecision({ before: mate(3), after: cp(700) }, policy),
    ).toBe(true);
    expect(
      shouldVerifyVariantTrendDecision({ before: cp(0), after: cp(-300) }, policy),
    ).toBe(true);
    expect(
      shouldVerifyVariantTrendDecision({ before: cp(0), after: cp(300) }, policy),
    ).toBe(false);
    expect(
      shouldVerifyVariantTrendDecision({ before: cp(1000), after: cp(1500) }, policy),
    ).toBe(false);
    expect(
      shouldVerifyVariantTrendDecision({ before: cp(500), after: cp(100) }, policy),
    ).toBe(true);
    expect(
      shouldVerifyVariantTrendDecision({ before: cp(500), after: cp(200) }, policy),
    ).toBe(false);
  });

  it("uses raw evaluation only as a state-aware tie-breaker", () => {
    const dominantGain = scoreVariantTrendLine([
      { before: cp(1000), after: cp(1500) },
    ], policy);
    const dominantLoss = scoreVariantTrendLine([
      { before: cp(1500), after: cp(1000) },
    ], policy);
    const initiativeLoss = scoreVariantTrendLine([
      { before: cp(500), after: cp(100) },
    ], policy);
    const unclearLoss = scoreVariantTrendLine([
      { before: cp(100), after: cp(-100) },
    ], policy);
    const severeLoss = scoreVariantTrendLine([
      { before: cp(-1000), after: cp(-1500) },
    ], policy);

    expect(dominantGain?.score).toBe(92);
    expect(dominantLoss?.score).toBe(92);
    expect(initiativeLoss?.score).toBe(88);
    expect(unclearLoss?.score).toBe(88);
    expect(severeLoss?.score).toBe(81);
    expect(dominantGain?.favorableMomentumCount).toBe(0);
    expect(dominantLoss?.unfavorableMomentumCount).toBe(0);
    expect(initiativeLoss?.unfavorableMomentumCount).toBe(1);
    expect(unclearLoss?.unfavorableMomentumCount).toBe(1);
  });

  it("grades one-bucket declines by evaluation loss and keeps severe entries harsh", () => {
    const softDecline = scoreVariantTrendLine([
      { before: cp(190), after: cp(40) },
    ], policy);
    const moderateDecline = scoreVariantTrendLine([
      { before: cp(400), after: cp(0) },
    ], policy);
    const strongDecline = scoreVariantTrendLine([
      { before: cp(50), after: cp(-600) },
    ], policy);
    const severeEntry = scoreVariantTrendLine([
      { before: cp(-300), after: cp(-700) },
    ], policy);

    expect(softDecline?.score).toBe(64);
    expect(moderateDecline?.score).toBe(44);
    expect(strongDecline?.score).toBe(20);
    expect(severeEntry?.score).toBe(48);
  });

  it("keeps dominant-to-initiative losses primarily inside the quality bonus", () => {
    const repeatedlyReducedAdvantage = scoreVariantTrendLine([
      { before: cp(810), after: cp(410) },
      { before: cp(1190), after: cp(490) },
      { before: cp(1310), after: cp(210) },
      { before: cp(890), after: cp(290) },
    ], policy);

    expect(repeatedlyReducedAdvantage?.handlingScore).toBe(76);
    expect(repeatedlyReducedAdvantage?.qualityBonus).toBe(3);
    expect(repeatedlyReducedAdvantage?.score).toBe(79);
  });

  it("does not repeatedly penalize a Crazyhouse line merely for remaining in forced loss", () => {
    const crazyhousePolicy = { ...policy, forcedLossStatePenalty: 0 };
    const heldForcedLoss = scoreVariantTrendLine([
      { before: mate(-8), after: mate(-7) },
      { before: mate(-6), after: mate(-5) },
      { before: mate(-9), after: mate(-8) },
      { before: mate(-5), after: mate(-4) },
    ], crazyhousePolicy);

    expect(heldForcedLoss?.handlingScore).toBe(48);
    expect(heldForcedLoss?.qualityBonus).toBe(4);
    expect(heldForcedLoss?.resiliencePenalty).toBe(0);
    expect(heldForcedLoss?.score).toBe(52);
  });

  it("distinguishes meaningful improvement and deterioration inside severe disadvantage", () => {
    const improved = scoreVariantTrendLine([
      { before: cp(-1410), after: cp(-710) },
    ], policy);
    const worsened = scoreVariantTrendLine([
      { before: cp(-910), after: cp(-2410) },
    ], policy);

    expect(improved?.handlingScore).toBe(77);
    expect(worsened?.handlingScore).toBe(61);
    expect(improved?.qualityBonus).toBe(16);
    expect(worsened?.qualityBonus).toBe(4);
    expect(improved?.score).toBe(93);
    expect(worsened?.score).toBe(65);
  });

  it("grades pressure-to-severe handling by the size of the evaluation loss", () => {
    const moderateLoss = scoreVariantTrendLine([{ before: cp(-330), after: cp(-890) }], policy);
    const largeLoss = scoreVariantTrendLine([{ before: cp(-420), after: cp(-1070) }], policy);
    const extremeLoss = scoreVariantTrendLine([{ before: cp(-280), after: cp(-1590) }], policy);

    expect(moderateLoss?.decisionScores[0]?.handlingPoints).toBe(12);
    expect(largeLoss?.decisionScores[0]?.handlingPoints).toBe(8);
    expect(extremeLoss?.decisionScores[0]?.handlingPoints).toBe(4);
  });

  it("grades a missed forced mate by the practical state left behind", () => {
    const dominant = scoreVariantTrendLine([{ before: mate(5), after: cp(800) }], policy);
    const unclear = scoreVariantTrendLine([{ before: mate(5), after: cp(80) }], policy);
    const pressured = scoreVariantTrendLine([{ before: mate(5), after: cp(-270) }], policy);
    const severe = scoreVariantTrendLine([{ before: mate(5), after: cp(-890) }], policy);
    const forcedLoss = scoreVariantTrendLine([{ before: mate(5), after: mate(-4) }], policy);

    expect(dominant?.decisionScores[0]?.handlingPoints).toBe(15);
    expect(unclear?.decisionScores[0]?.handlingPoints).toBe(8);
    expect(pressured?.decisionScores[0]?.handlingPoints).toBe(6);
    expect(severe?.decisionScores[0]?.handlingPoints).toBe(3);
    expect(forcedLoss?.decisionScores[0]?.handlingPoints).toBe(0);
  });

  it("uses modest distinctions when severe disadvantage becomes forced loss", () => {
    const distantMateFromHopeless = scoreVariantTrendLine([
      { before: cp(-2290), after: mate(-6) },
    ], policy);
    const ordinaryDiscovery = scoreVariantTrendLine([
      { before: cp(-1410), after: mate(-4) },
    ], policy);
    const shortMateFromLessSevere = scoreVariantTrendLine([
      { before: cp(-910), after: mate(-2) },
    ], policy);

    expect(distantMateFromHopeless?.decisionScores[0]?.handlingPoints).toBe(7);
    expect(ordinaryDiscovery?.decisionScores[0]?.handlingPoints).toBe(5);
    expect(shortMateFromLessSevere?.decisionScores[0]?.handlingPoints).toBe(4);
  });

  it("keeps the agreed initiative-to-unclear decline thresholds", () => {
    const soft = scoreVariantTrendLine([{ before: cp(160), after: cp(40) }], policy);
    const moderate = scoreVariantTrendLine([{ before: cp(470), after: cp(20) }], policy);
    const strong = scoreVariantTrendLine([{ before: cp(580), after: cp(0) }], policy);

    expect(soft?.decisionScores[0]?.handlingPoints).toBe(16);
    expect(moderate?.decisionScores[0]?.handlingPoints).toBe(11);
    expect(strong?.decisionScores[0]?.handlingPoints).toBe(5);
  });

  it("applies a modest line outcome penalty when trainee declines accumulate", () => {
    const gradualFumble = scoreVariantTrendLine([
      { before: cp(900), after: cp(500) },
      { before: cp(500), after: cp(0) },
      { before: cp(100), after: cp(50) },
    ], policy);

    expect(gradualFumble?.startState).toBe("dominant");
    expect(gradualFumble?.endState).toBe("unclear");
    expect(gradualFumble?.unfavorableTransitions).toBe(2);
    expect(gradualFumble?.lineOutcomePenalty).toBe(5);
  });

  it("does not blame the trainee when only opponent replies worsen the line outcome", () => {
    const opponentDrivenDecline = scoreVariantTrendLine([
      { before: cp(900), after: cp(800) },
      { before: cp(0), after: cp(50) },
    ], policy);

    expect(opponentDrivenDecline?.startState).toBe("dominant");
    expect(opponentDrivenDecline?.endState).toBe("unclear");
    expect(opponentDrivenDecline?.unfavorableTransitions).toBe(0);
    expect(opponentDrivenDecline?.lineOutcomePenalty).toBe(0);
  });

  it("does not apply a line outcome penalty to an all-exact defense", () => {
    const exactDefense = scoreVariantTrendLine([
      { before: cp(900), after: cp(500), matchedBestMove: true },
      { before: cp(500), after: cp(0), matchedBestMove: true },
    ], policy);

    expect(exactDefense?.startState).toBe("dominant");
    expect(exactDefense?.endState).toBe("unclear");
    expect(exactDefense?.lineOutcomePenalty).toBe(0);
    expect(exactDefense?.score).toBe(100);
  });

  it("does not apply a line outcome penalty when the trainee completes the win", () => {
    const completedWin = scoreVariantTrendLine(
      [
        { before: mate(3), after: cp(300) },
        { before: cp(300), after: cp(0) },
      ],
      policy,
      { completedWinSource: "trainee" },
    );

    expect(completedWin?.lineOutcomePenalty).toBe(0);
  });

  it("scales meaningful line outcome penalties by the final practical damage", () => {
    const winningToLosing = scoreVariantTrendLine([
      { before: cp(900), after: cp(500) },
      { before: cp(500), after: cp(-300) },
    ], policy);
    const severeToForcedLoss = scoreVariantTrendLine([
      { before: cp(-900), after: cp(-1200) },
      { before: cp(-1200), after: mate(-3) },
    ], policy);
    const forcedMateToUnclear = scoreVariantTrendLine([
      { before: mate(3), after: cp(0) },
    ], policy);

    expect(winningToLosing?.lineOutcomePenalty).toBe(8);
    expect(severeToForcedLoss?.lineOutcomePenalty).toBe(10);
    expect(forcedMateToUnclear?.lineOutcomePenalty).toBe(6);
  });

  it("materially penalizes losing mate when only the opponent restores it", () => {
    const opponentRecoveredLine = scoreVariantTrendLine([
      { before: mate(4), after: cp(470) },
      { before: mate(6), after: mate(5) },
      { before: mate(5), after: cp(710) },
      { before: mate(4), after: mate(3) },
    ], policy);

    expect(opponentRecoveredLine?.handlingScore).toBe(63);
    expect(opponentRecoveredLine?.qualityBonus).toBe(14);
    expect(opponentRecoveredLine?.score).toBe(77);
  });

  it("treats a gradual near-equal slide as human rather than a collapse", () => {
    const humanLine = scoreVariantTrendLine([
      { before: cp(190), after: cp(100) },
      { before: cp(160), after: cp(90) },
      { before: cp(160), after: cp(60) },
      { before: cp(60), after: cp(-70) },
    ], policy);

    expect(humanLine?.score).toBe(85);
    expect(humanLine?.collapseCount).toBe(0);
    expect(humanLine?.unfavorableTransitions).toBe(1);
  });

  it("awards a perfect score when every decision matches Fairy Stockfish", () => {
    const exactFsfLine = scoreVariantTrendLine([
      { before: cp(900), after: cp(700), matchedBestMove: true },
      { before: cp(700), after: cp(1500), matchedBestMove: true },
      { before: cp(-800), after: cp(-1200), matchedBestMove: true },
      { before: mate(-4), after: mate(-3), matchedBestMove: true },
    ], policy);

    expect(exactFsfLine?.exactBestMoveCount).toBe(4);
    expect(exactFsfLine?.severeStateCount).toBe(1);
    expect(exactFsfLine?.forcedLossStateCount).toBe(1);
    expect(exactFsfLine?.resiliencePenalty).toBe(0);
    expect(exactFsfLine?.handlingScore).toBe(80);
    expect(exactFsfLine?.qualityBonus).toBe(20);
    expect(exactFsfLine?.score).toBe(100);
    expect(exactFsfLine?.collapseCount).toBe(0);
    expect(exactFsfLine?.unfavorableTransitions).toBe(0);
    expect(exactFsfLine?.unfavorableMomentumCount).toBe(0);
    expect(exactFsfLine?.maintainedTransitions).toBe(4);
  });

  it("treats the reported Black historical line as held from Black's perspective", () => {
    const blackHistoricalLine = scoreVariantTrendLine([
      { before: cp(310), after: cp(130) },
      { before: cp(830), after: cp(960) },
      { before: cp(940), after: cp(610) },
      { before: cp(770), after: cp(920) },
    ], policy);

    expect(blackHistoricalLine?.handlingScore).toBe(80);
    expect(blackHistoricalLine?.qualityBonus).toBe(12);
    expect(blackHistoricalLine?.score).toBe(92);
    expect(blackHistoricalLine?.maintainedTransitions).toBe(4);
    expect(blackHistoricalLine?.unfavorableTransitions).toBe(0);
    expect(blackHistoricalLine?.collapseCount).toBe(0);
  });

  it("caps uncertain precision inside the 20-point quality bonus", () => {
    const heldDominant = scoreVariantTrendLine([
      { before: cp(2000), after: cp(1400) },
    ], policy);
    const exactDominant = scoreVariantTrendLine([
      { before: cp(2000), after: cp(1400), matchedBestMove: true },
    ], policy);

    expect(heldDominant?.handlingScore).toBe(80);
    expect(exactDominant?.handlingScore).toBe(80);
    expect(heldDominant?.qualityBonus).toBe(12);
    expect(exactDominant?.qualityBonus).toBe(20);
  });

  it("rejects exact-engine credit when verified child analysis shows a major contradiction", () => {
    const contradictory = {
      before: cp(300),
      after: cp(-700),
      matchedBestMove: true,
    };
    const trustedExact = {
      before: cp(300),
      after: cp(250),
      matchedBestMove: true,
    };

    expect(isVariantTrendDecisionContradictory(contradictory, policy)).toBe(true);
    expect(isVariantTrendDecisionContradictory(trustedExact, policy)).toBe(false);
    expect(scoreVariantTrendLine([{ ...contradictory, matchedBestMove: false }], policy)?.score).toBe(0);
  });

  it("gives partial resistance credit when a forced-loss escape immediately disappears", () => {
    const falseEscape = scoreVariantTrendLine([
      { before: mate(-3), after: cp(-800) },
      { before: mate(-4), after: mate(-3) },
    ], policy);

    expect(falseEscape?.favorableTransitions).toBe(0);
    expect(falseEscape?.maintainedTransitions).toBe(2);
    expect(falseEscape?.score).toBe(48);
  });

  it("applies path penalties only while remaining in severe or forced-loss states", () => {
    const severeEntryThenHold = scoreVariantTrendLine([
      { before: cp(-300), after: cp(-700) },
      { before: cp(-700), after: cp(-800) },
    ], policy);
    const forcedLossEntryThenHold = scoreVariantTrendLine([
      { before: cp(-700), after: mate(-4) },
      { before: mate(-4), after: mate(-3) },
    ], policy);

    expect(severeEntryThenHold?.resiliencePenalty).toBe(3);
    expect(forcedLossEntryThenHold?.resiliencePenalty).toBe(4);
  });

  it("keeps momentum secondary to meaningful bucket transitions", () => {
    const userLine = scoreVariantTrendLine([
      { before: cp(200), after: cp(400) },
      { before: cp(400), after: cp(900) },
      { before: cp(900), after: cp(200) },
    ], policy);
    const originalLine = scoreVariantTrendLine([
      { before: cp(200), after: cp(600) },
      { before: cp(600), after: cp(1400) },
      { before: cp(1400), after: cp(1000) },
    ], policy);

    expect(originalLine?.score).toBeGreaterThan(userLine?.score ?? 100);
  });

  it("compares lines only after applying the configured margin", () => {
    const user = scoreVariantTrendLine([{ before: cp(0), after: cp(250) }], policy);
    const original = scoreVariantTrendLine([{ before: cp(0), after: cp(0) }], policy);
    expect(compareVariantTrendLines({ original, policy, user }).outplayedOriginal).toBe(false);
    expect(compareVariantTrendLines({ original: user, policy, user }).outplayedOriginal).toBe(false);
  });

  it("uses terminal wins before score averages unless the win was opponent-assisted", () => {
    const terminalUser = scoreVariantTrendLine(
      [{ before: cp(0), after: cp(-300) }],
      policy,
      { completedWinSource: "trainee" },
    );
    const strongerNonTerminal = scoreVariantTrendLine([
      { before: cp(0), after: cp(300), matchedBestMove: true },
    ], policy);
    const assistedTerminalUser = scoreVariantTrendLine(
      [{ before: mate(2), after: cp(300) }],
      policy,
      { completedWinSource: "opponent" },
    );

    expect(
      compareVariantTrendLines({ original: strongerNonTerminal, policy, user: terminalUser })
        .outplayedOriginal,
    ).toBe(true);
    expect(
      compareVariantTrendLines({ original: strongerNonTerminal, policy, user: assistedTerminalUser })
        .outplayedOriginal,
    ).toBe(false);
  });

  it("never calls an equal displayed score an outplay", () => {
    const user = scoreVariantTrendLine(
      [{ before: mate(1), after: mate(1), matchedBestMove: true }],
      policy,
      { completedWinSource: "trainee" },
    );
    const original = scoreVariantTrendLine(
      [{ before: mate(1), after: mate(1), matchedBestMove: true }],
      policy,
    );

    expect(user?.score).toBe(100);
    expect(original?.score).toBe(100);
    expect(compareVariantTrendLines({ original, policy, user }).outplayedOriginal).toBe(false);
  });
});
