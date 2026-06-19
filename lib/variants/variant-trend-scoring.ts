export type VariantTrendState =
  | "forced_loss"
  | "severe_disadvantage"
  | "under_pressure"
  | "unclear"
  | "initiative"
  | "dominant"
  | "forced_mate";

export type VariantTrendScoringPolicy = {
  advantageCp: number;
  declineSoftCp: number;
  declineStrongCp: number;
  forcedLossStatePenalty: number;
  hysteresisCp: number;
  momentumModerateAdjustment: number;
  momentumModerateCp: number;
  momentumStrongAdjustment: number;
  momentumStrongCp: number;
  outplayMargin: number;
  scoringDepth: number;
  severeStatePenalty: number;
  slightAdvantageCp: number;
  verificationDepth: number;
};

export type VariantTrendEvaluation = {
  mateIn: number | null;
  scoreCp: number | null;
};

export type VariantTrendDecision = {
  after: VariantTrendEvaluation;
  before: VariantTrendEvaluation;
  matchedBestMove?: boolean;
};

export type VariantTrendDecisionScore = {
  after: VariantTrendEvaluation;
  afterState: VariantTrendState;
  before: VariantTrendEvaluation;
  beforeState: VariantTrendState;
  handlingPoints: number;
  matchedBestMove: boolean;
  qualityPoints: number;
  resiliencePenalty: number;
};

export type VariantTrendLineScore = {
  collapseCount: number;
  completedWithWin: boolean;
  decisionScores: VariantTrendDecisionScore[];
  endState: VariantTrendState;
  exactBestMoveCount: number;
  favorableTransitions: number;
  forcedLossStateCount: number;
  favorableMomentumCount: number;
  handlingScore: number;
  lineOutcomePenalty: number;
  maintainedTransitions: number;
  missedOpportunityCount: number;
  momentumAdjustment: number;
  opponentAssistedMateRecoveryCount: number;
  qualityBonus: number;
  resiliencePenalty: number;
  score: number;
  severeStateCount: number;
  startState: VariantTrendState;
  states: VariantTrendState[];
  unfavorableTransitions: number;
  unfavorableMomentumCount: number;
};

export type VariantTrendComparison = {
  original: VariantTrendLineScore | null;
  outplayedOriginal: boolean;
  user: VariantTrendLineScore | null;
};

export type VariantTrendLineOptions = {
  completedWinSource?: "opponent" | "trainee";
};

const STATE_RANK: Record<VariantTrendState, number> = {
  forced_loss: 0,
  severe_disadvantage: 1,
  under_pressure: 2,
  unclear: 3,
  initiative: 4,
  dominant: 5,
  forced_mate: 6,
};

const STATE_LABEL: Record<VariantTrendState, string> = {
  forced_loss: "Forced loss",
  severe_disadvantage: "Severe disadvantage",
  under_pressure: "Under pressure",
  unclear: "Unclear",
  initiative: "Initiative",
  dominant: "Dominant",
  forced_mate: "Forced mate",
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function clampComponent(value: number, maximum: number): number {
  return Math.max(0, Math.min(maximum, Math.round(value)));
}

function classifyCp(scoreCp: number, policy: VariantTrendScoringPolicy): VariantTrendState {
  if (scoreCp < -policy.advantageCp) return "severe_disadvantage";
  if (scoreCp < -policy.slightAdvantageCp) return "under_pressure";
  if (scoreCp <= policy.slightAdvantageCp) return "unclear";
  if (scoreCp <= policy.advantageCp) return "initiative";
  return "dominant";
}

function stateBoundary(
  lower: VariantTrendState,
  upper: VariantTrendState,
  policy: VariantTrendScoringPolicy,
): number | null {
  const key = `${lower}:${upper}`;
  if (key === "severe_disadvantage:under_pressure") return -policy.advantageCp;
  if (key === "under_pressure:unclear") return -policy.slightAdvantageCp;
  if (key === "unclear:initiative") return policy.slightAdvantageCp;
  if (key === "initiative:dominant") return policy.advantageCp;
  return null;
}

export function classifyVariantTrendState(
  evaluation: VariantTrendEvaluation,
  policy: VariantTrendScoringPolicy,
  previousState?: VariantTrendState,
): VariantTrendState | null {
  if (evaluation.mateIn !== null) return evaluation.mateIn > 0 ? "forced_mate" : "forced_loss";
  if (evaluation.scoreCp === null) return null;
  const rawState = classifyCp(evaluation.scoreCp, policy);
  if (!previousState || rawState === previousState) return rawState;
  const previousRank = STATE_RANK[previousState];
  const rawRank = STATE_RANK[rawState];
  if (Math.abs(previousRank - rawRank) !== 1) return rawState;
  const lower = previousRank < rawRank ? previousState : rawState;
  const upper = previousRank < rawRank ? rawState : previousState;
  const boundary = stateBoundary(lower, upper, policy);
  if (boundary === null) return rawState;
  return Math.abs(evaluation.scoreCp - boundary) < policy.hysteresisCp
    ? previousState
    : rawState;
}

export function shouldVerifyVariantTrendDecision(
  decision: VariantTrendDecision,
  policy: VariantTrendScoringPolicy,
): boolean {
  const before = classifyVariantTrendState(decision.before, policy);
  const after = before
    ? classifyVariantTrendState(decision.after, policy, before)
    : null;
  if (!before || !after) return false;
  const rankDelta = STATE_RANK[after] - STATE_RANK[before];
  return (
    decision.before.mateIn !== null ||
    decision.after.mateIn !== null ||
    rankDelta < 0 ||
    rankDelta >= 2 ||
    (before === after && sameStateMomentumAdjustment(before, decision, policy) !== 0)
  );
}

export function isVariantTrendDecisionContradictory(
  decision: VariantTrendDecision,
  policy: VariantTrendScoringPolicy,
): boolean {
  const before = classifyVariantTrendState(decision.before, policy);
  const after = before
    ? classifyVariantTrendState(decision.after, policy, before)
    : null;
  if (!before || !after) return false;
  const rankDelta = STATE_RANK[after] - STATE_RANK[before];
  return rankDelta <= -2 || (after === "forced_loss" && before !== "forced_loss");
}

function sameStateMomentumAdjustment(
  state: VariantTrendState,
  decision: VariantTrendDecision,
  policy: VariantTrendScoringPolicy,
): number {
  if (decision.before.scoreCp === null || decision.after.scoreCp === null) return 0;
  const deltaCp = decision.after.scoreCp - decision.before.scoreCp;
  const magnitude = Math.abs(deltaCp);
  const direction = Math.sign(deltaCp);

  if (state === "dominant" || state === "severe_disadvantage") return 0;
  if (
    (state === "initiative" || state === "under_pressure") &&
    magnitude >= policy.momentumStrongCp
  ) {
    return direction * policy.momentumModerateAdjustment;
  }
  if (state === "unclear" && magnitude >= policy.momentumStrongCp) {
    return direction * policy.momentumStrongAdjustment;
  }
  if (state === "unclear" && magnitude >= policy.momentumModerateCp) {
    return direction * policy.momentumModerateAdjustment;
  }
  return 0;
}

function oneBucketDeclineLevel(
  after: VariantTrendState,
  decision: VariantTrendDecision,
  policy: VariantTrendScoringPolicy,
): "moderate" | "soft" | "strong" {
  if (
    after === "forced_loss" ||
    after === "severe_disadvantage" ||
    decision.before.scoreCp === null ||
    decision.after.scoreCp === null
  ) {
    return "strong";
  }

  const evaluationLoss = decision.before.scoreCp - decision.after.scoreCp;
  if (evaluationLoss <= policy.declineSoftCp) return "soft";
  if (evaluationLoss <= policy.declineStrongCp) return "moderate";
  return "strong";
}

function evaluationLossCp(decision: VariantTrendDecision): number | null {
  if (decision.before.scoreCp === null || decision.after.scoreCp === null) return null;
  return decision.before.scoreCp - decision.after.scoreCp;
}

function missedForcedMateHandling(after: VariantTrendState): number {
  if (after === "dominant") return 15;
  if (after === "initiative") return 11;
  if (after === "unclear") return 8;
  if (after === "under_pressure") return 6;
  if (after === "severe_disadvantage") return 3;
  if (after === "forced_loss") return 0;
  return 20;
}

function pressureToSevereHandling(
  decision: VariantTrendDecision,
  policy: VariantTrendScoringPolicy,
): number {
  const evaluationLoss = evaluationLossCp(decision);
  if (evaluationLoss === null) return 5;
  if (evaluationLoss <= policy.advantageCp) return 12;
  if (evaluationLoss <= policy.declineStrongCp * 2) return 8;
  return 4;
}

function severeToForcedLossHandling(decision: VariantTrendDecision): number {
  if (decision.before.scoreCp === null || decision.after.mateIn === null) return 5;
  const mateDistance = Math.abs(decision.after.mateIn);
  if (decision.before.scoreCp <= -1800 && mateDistance >= 5) return 7;
  if (decision.before.scoreCp > -1200 && mateDistance <= 2) return 4;
  return 5;
}

function lineOutcomePenalty({
  allDecisionsMatchedBestMove,
  completedWinSource,
  endState,
  startState,
  unfavorableTransitions,
}: {
  allDecisionsMatchedBestMove: boolean;
  completedWinSource: VariantTrendLineOptions["completedWinSource"];
  endState: VariantTrendState;
  startState: VariantTrendState;
  unfavorableTransitions: number;
}): number {
  if (
    completedWinSource === "trainee" ||
    allDecisionsMatchedBestMove ||
    unfavorableTransitions === 0
  ) {
    return 0;
  }

  const rankLoss = STATE_RANK[startState] - STATE_RANK[endState];
  if (rankLoss <= 0) return 0;
  if (endState === "forced_loss" && startState !== "forced_loss") return 10;
  if (startState === "forced_mate") {
    if (
      endState === "under_pressure" ||
      endState === "severe_disadvantage" ||
      endState === "forced_loss"
    ) {
      return 10;
    }
    if (endState === "unclear") return 6;
    if (endState === "dominant") return 0;
  }
  const startedFavorable =
    startState === "initiative" || startState === "dominant" || startState === "forced_mate";
  const endedUnfavorable =
    endState === "under_pressure" ||
    endState === "severe_disadvantage" ||
    endState === "forced_loss";
  if (startedFavorable && endedUnfavorable) return 8;
  if (startState === "dominant" && endState === "unclear") return 5;
  if (rankLoss === 1) return 0;
  return 5;
}

function decisionHandlingPoints({
  after,
  before,
  decision,
  forcedLossEscapeFailed,
  rankDelta,
  recoveryKind,
  retainedWinningPressure,
  policy,
}: {
  after: VariantTrendState;
  before: VariantTrendState;
  decision: VariantTrendDecision;
  forcedLossEscapeFailed: boolean;
  rankDelta: number;
  recoveryKind: "opponent_assisted" | "trainee_created" | null;
  retainedWinningPressure: boolean;
  policy: VariantTrendScoringPolicy;
}): number {
  if (decision.matchedBestMove || recoveryKind === "trainee_created") return 20;
  if (retainedWinningPressure) return 15;
  if (recoveryKind === "opponent_assisted") return 8;
  if (forcedLossEscapeFailed) return 12;
  if (before === "forced_mate" && after !== "forced_mate") {
    return missedForcedMateHandling(after);
  }
  if (before === "dominant" && after === "initiative") {
    const evaluationLoss = evaluationLossCp(decision);
    return evaluationLoss !== null && evaluationLoss > policy.declineStrongCp * 2 ? 16 : 20;
  }
  if (before === "under_pressure" && after === "severe_disadvantage") {
    return pressureToSevereHandling(decision, policy);
  }
  if (before === "severe_disadvantage" && after === "forced_loss") {
    return severeToForcedLossHandling(decision);
  }
  if (before === "severe_disadvantage" && after === "severe_disadvantage") {
    const evaluationLoss = evaluationLossCp(decision);
    return evaluationLoss !== null && evaluationLoss > policy.declineStrongCp * 2 ? 16 : 20;
  }
  if (rankDelta >= 0) return after === "forced_loss" ? 12 : 20;
  if (rankDelta === -1) {
    const declineLevel = oneBucketDeclineLevel(after, decision, policy);
    if (declineLevel === "soft") return 16;
    if (declineLevel === "moderate") return 11;
    return 5;
  }
  if (rankDelta === -2) return 3;
  return 0;
}

function decisionQualityPoints({
  after,
  before,
  decision,
  forcedLossEscapeFailed,
  rankDelta,
  recoveryKind,
  retainedWinningPressure,
  policy,
}: {
  after: VariantTrendState;
  before: VariantTrendState;
  decision: VariantTrendDecision;
  forcedLossEscapeFailed: boolean;
  rankDelta: number;
  recoveryKind: "opponent_assisted" | "trainee_created" | null;
  retainedWinningPressure: boolean;
  policy: VariantTrendScoringPolicy;
}): number {
  if (decision.matchedBestMove || recoveryKind === "trainee_created") return 5;
  if (retainedWinningPressure) return 4;
  if (recoveryKind === "opponent_assisted") return 0;
  if (forcedLossEscapeFailed) return 1;
  if (before === "dominant" && after === "initiative") {
    const evaluationLoss = evaluationLossCp(decision);
    if (evaluationLoss === null || evaluationLoss > policy.declineStrongCp * 2) return 0;
    if (evaluationLoss > policy.declineSoftCp) return 1;
    return 2;
  }
  if (before === "severe_disadvantage" && after === "severe_disadvantage") {
    const evaluationLoss = evaluationLossCp(decision);
    if (evaluationLoss === null) return 3;
    if (evaluationLoss >= policy.momentumStrongCp) return 1;
    if (evaluationLoss <= -policy.momentumStrongCp) return 4;
    return 3;
  }
  if (rankDelta >= 2) return 5;
  if (rankDelta === 1) return 4;
  if (rankDelta < 0) return 0;
  if (after === "forced_mate") return 5;
  if (after === "forced_loss") return 1;
  if (
    before === "dominant" ||
    after === "dominant" ||
    before === "severe_disadvantage" ||
    after === "severe_disadvantage"
  ) {
    return 3;
  }
  const adjustment = sameStateMomentumAdjustment(after, decision, policy);
  if (adjustment > 0) return 4;
  if (adjustment < 0) return 2;
  return 3;
}

export function scoreVariantTrendLine(
  decisions: VariantTrendDecision[],
  policy: VariantTrendScoringPolicy,
  options: VariantTrendLineOptions = {},
): VariantTrendLineScore | null {
  const classifiedDecisions: Array<{
    after: VariantTrendState;
    before: VariantTrendState;
    decision: VariantTrendDecision;
  }> = [];
  let classifiedPreviousState: VariantTrendState | undefined;
  for (const decision of decisions) {
    const before = classifyVariantTrendState(decision.before, policy, classifiedPreviousState);
    if (!before) continue;
    const after = classifyVariantTrendState(decision.after, policy, before);
    if (!after) continue;
    classifiedDecisions.push({ after, before, decision });
    classifiedPreviousState = after;
  }
  const mateRecoveryKind = (
    decisionIndex: number,
  ): "opponent_assisted" | "trainee_created" | null => {
    for (let index = decisionIndex + 1; index < classifiedDecisions.length; index += 1) {
      const later = classifiedDecisions[index];
      if (!later) continue;
      if (later.before === "forced_mate") return "opponent_assisted";
      if (later.after === "forced_mate") return "trainee_created";
    }
    if (options.completedWinSource === "opponent") return "opponent_assisted";
    if (options.completedWinSource === "trainee") return "trainee_created";
    return null;
  };
  const states: VariantTrendState[] = [];
  const handlingPoints: number[] = [];
  const qualityPoints: number[] = [];
  const decisionScores: VariantTrendDecisionScore[] = [];
  let favorableTransitions = 0;
  let unfavorableTransitions = 0;
  let collapseCount = 0;
  let exactBestMoveCount = 0;
  let maintainedTransitions = 0;
  let missedOpportunityCount = 0;
  let momentumAdjustment = 0;
  let opponentAssistedMateRecoveryCount = 0;
  let severeStateCount = 0;
  let forcedLossStateCount = 0;
  let penalizedSevereStateCount = 0;
  let penalizedForcedLossStateCount = 0;
  let favorableMomentumCount = 0;
  let unfavorableMomentumCount = 0;
  for (const [classifiedIndex, { after, before, decision }] of classifiedDecisions.entries()) {
    if (states.length === 0) states.push(before);
    states.push(after);
    const delta = STATE_RANK[after] - STATE_RANK[before];
    const trustedEngineMatch = decision.matchedBestMove === true;
    const recoveryKind =
      before === "forced_mate" && after !== "forced_mate"
        ? mateRecoveryKind(classifiedIndex)
        : null;
    const recoveredMateTransition = recoveryKind !== null;
    const retainedWinningPressure = before === "forced_mate" && after === "dominant";
    const nextDecision = classifiedDecisions[classifiedIndex + 1];
    const forcedLossEscapeFailed =
      before === "forced_loss" &&
      after !== "forced_loss" &&
      nextDecision?.before === "forced_loss";
    if (trustedEngineMatch) {
      maintainedTransitions += 1;
    } else {
      if (delta > 0 && !forcedLossEscapeFailed) favorableTransitions += 1;
      if (delta < 0 && !recoveredMateTransition && !retainedWinningPressure) {
        unfavorableTransitions += 1;
      }
      if (
        delta === 0 ||
        recoveredMateTransition ||
        retainedWinningPressure ||
        forcedLossEscapeFailed
      ) {
        maintainedTransitions += 1;
      }
    }
    if (
      !trustedEngineMatch &&
      !recoveredMateTransition &&
      !retainedWinningPressure &&
      (delta <= -2 || (after === "forced_loss" && before !== "forced_loss"))
    ) {
      collapseCount += 1;
    }
    if (
      !trustedEngineMatch &&
      !recoveredMateTransition &&
      !retainedWinningPressure &&
      before === "forced_mate" &&
      after !== "forced_mate"
    ) {
      missedOpportunityCount += 1;
    }
    if (recoveryKind === "opponent_assisted") opponentAssistedMateRecoveryCount += 1;
    if (after === "severe_disadvantage") severeStateCount += 1;
    if (after === "forced_loss") forcedLossStateCount += 1;
    if (
      !recoveredMateTransition &&
      !decision.matchedBestMove &&
      before === "severe_disadvantage" &&
      after === "severe_disadvantage"
    ) {
      penalizedSevereStateCount += 1;
    }
    if (
      !recoveredMateTransition &&
      !decision.matchedBestMove &&
      before === "forced_loss" &&
      after === "forced_loss"
    ) {
      penalizedForcedLossStateCount += 1;
    }
    if (decision.matchedBestMove) exactBestMoveCount += 1;
    const decisionMomentumAdjustment =
      !trustedEngineMatch &&
      delta === 0 &&
      after !== "forced_mate" &&
      after !== "forced_loss"
        ? sameStateMomentumAdjustment(after, decision, policy)
        : 0;
    momentumAdjustment += decisionMomentumAdjustment;
    if (decisionMomentumAdjustment > 0) favorableMomentumCount += 1;
    if (decisionMomentumAdjustment < 0) unfavorableMomentumCount += 1;
    const handlingPoint = decisionHandlingPoints({
      after,
      before,
      decision,
      forcedLossEscapeFailed,
      rankDelta: delta,
      recoveryKind,
      retainedWinningPressure,
      policy,
    });
    const qualityPoint = decisionQualityPoints({
      after,
      before,
      decision,
      forcedLossEscapeFailed,
      rankDelta: delta,
      recoveryKind,
      retainedWinningPressure,
      policy,
    });
    const decisionResiliencePenalty =
      (!recoveredMateTransition &&
      !decision.matchedBestMove &&
      before === "severe_disadvantage" &&
      after === "severe_disadvantage"
        ? policy.severeStatePenalty
        : 0) +
      (!recoveredMateTransition &&
      !decision.matchedBestMove &&
      before === "forced_loss" &&
      after === "forced_loss"
        ? policy.forcedLossStatePenalty
        : 0);
    handlingPoints.push(handlingPoint);
    qualityPoints.push(qualityPoint);
    decisionScores.push({
      after: decision.after,
      afterState: after,
      before: decision.before,
      beforeState: before,
      handlingPoints: handlingPoint,
      matchedBestMove: decision.matchedBestMove === true,
      qualityPoints: qualityPoint,
      resiliencePenalty: decisionResiliencePenalty,
    });
  }

  if (handlingPoints.length === 0 || states.length === 0) return null;
  const endState = states.at(-1) ?? states[0];
  const startState = states[0];
  const resiliencePenalty =
    penalizedSevereStateCount * policy.severeStatePenalty +
    penalizedForcedLossStateCount * policy.forcedLossStatePenalty;
  const outcomePenalty = lineOutcomePenalty({
    allDecisionsMatchedBestMove: exactBestMoveCount === classifiedDecisions.length,
    completedWinSource: options.completedWinSource,
    endState,
    startState,
    unfavorableTransitions,
  });
  const handlingScore = clampComponent(
    (handlingPoints.reduce((sum, points) => sum + points, 0) / handlingPoints.length) * 4 -
      resiliencePenalty -
      outcomePenalty,
    80,
  );
  const qualityBonus = clampComponent(
    (qualityPoints.reduce((sum, points) => sum + points, 0) / qualityPoints.length) * 4,
    20,
  );
  return {
    collapseCount,
    completedWithWin: options.completedWinSource !== undefined,
    decisionScores,
    endState,
    exactBestMoveCount,
    favorableTransitions,
    favorableMomentumCount,
    forcedLossStateCount,
    handlingScore,
    lineOutcomePenalty: outcomePenalty,
    maintainedTransitions,
    missedOpportunityCount,
    momentumAdjustment,
    opponentAssistedMateRecoveryCount,
    qualityBonus,
    resiliencePenalty,
    score: clampScore(handlingScore + qualityBonus),
    severeStateCount,
    startState,
    states,
    unfavorableTransitions,
    unfavorableMomentumCount,
  };
}

export function compareVariantTrendLines({
  original,
  policy,
  user,
}: {
  original: VariantTrendLineScore | null;
  policy: VariantTrendScoringPolicy;
  user: VariantTrendLineScore | null;
}): VariantTrendComparison {
  return {
    original,
    outplayedOriginal:
      user !== null &&
      original !== null &&
      user.score !== original.score &&
      (
        (
          user.completedWithWin &&
          !original.completedWithWin &&
          user.opponentAssistedMateRecoveryCount === 0
        ) ||
        (
          user.completedWithWin === original.completedWithWin &&
          user.score >= original.score + policy.outplayMargin
        ) ||
        (
          user.completedWithWin &&
          !original.completedWithWin &&
          user.opponentAssistedMateRecoveryCount > 0 &&
          user.score >= original.score + policy.outplayMargin
        )
      ),
    user,
  };
}

export function formatVariantTrendState(state: VariantTrendState): string {
  return STATE_LABEL[state];
}
