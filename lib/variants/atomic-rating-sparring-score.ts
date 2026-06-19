import {
  computeMoveAccuracy,
  computeWinPercentFromCp,
} from "@/lib/quick-play-feedback";

export type AtomicDecisionScore = {
  originalAccuracy: number;
  originalWinPercent: number;
  outplayedOriginal: boolean;
  userAccuracy: number;
  userWinPercent: number;
};

export type AtomicMoveScore = {
  accuracy: number;
  winPercentAfter: number;
  winPercentBefore: number;
};

export type AtomicLineScore = {
  accuracy: number;
  moves: AtomicMoveScore[];
};

export type AtomicLineComparison = {
  originalAccuracy: number | null;
  outplayedOriginal: boolean;
  userAccuracy: number | null;
};

function scoreForPlayerAfterOpponentToMove(scoreCp: number): number {
  return -scoreCp;
}

export function scoreAtomicMove({
  childScoreCp,
  startingScoreCp,
}: {
  childScoreCp: number;
  startingScoreCp: number;
}): AtomicMoveScore {
  const winPercentBefore = computeWinPercentFromCp(startingScoreCp);
  const winPercentAfter = computeWinPercentFromCp(
    scoreForPlayerAfterOpponentToMove(childScoreCp),
  );
  return {
    accuracy: computeMoveAccuracy(winPercentBefore, winPercentAfter),
    winPercentAfter,
    winPercentBefore,
  };
}

export function scoreAtomicLine(moves: AtomicMoveScore[]): AtomicLineScore {
  const accuracy =
    moves.length > 0
      ? Math.round((moves.reduce((sum, move) => sum + move.accuracy, 0) / moves.length) * 10) / 10
      : 0;
  return { accuracy, moves };
}

export function compareAtomicLineAccuracies({
  originalAccuracy,
  userAccuracy,
}: {
  originalAccuracy: number | null;
  userAccuracy: number | null;
}): AtomicLineComparison {
  return {
    originalAccuracy,
    outplayedOriginal:
      userAccuracy !== null &&
      originalAccuracy !== null &&
      userAccuracy >= originalAccuracy + 2,
    userAccuracy,
  };
}

export function scoreAtomicDecision({
  originalChildScoreCp,
  startingScoreCp,
  userChildScoreCp,
}: {
  originalChildScoreCp: number;
  startingScoreCp: number;
  userChildScoreCp: number;
}): AtomicDecisionScore {
  const user = scoreAtomicMove({ childScoreCp: userChildScoreCp, startingScoreCp });
  const original = scoreAtomicMove({ childScoreCp: originalChildScoreCp, startingScoreCp });
  return {
    originalAccuracy: original.accuracy,
    originalWinPercent: original.winPercentAfter,
    outplayedOriginal: user.accuracy >= original.accuracy + 2,
    userAccuracy: user.accuracy,
    userWinPercent: user.winPercentAfter,
  };
}
