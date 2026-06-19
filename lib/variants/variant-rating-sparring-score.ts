import {
  computeMoveAccuracy,
  computeWinPercentFromCp,
} from "@/lib/quick-play-feedback";
import { areVariantUciMovesEqual } from "@/lib/variants/variant-move";

export type VariantMoveScore = {
  accuracy: number;
  winPercentAfter: number;
  winPercentBefore: number;
};

export type VariantLineScore = {
  accuracy: number;
  moves: VariantMoveScore[];
};

function scoreForPlayerAfterOpponentToMove(scoreCp: number): number {
  return -scoreCp;
}

export function scoreVariantMove({
  bestMoveUci,
  childScoreCp,
  playedMoveUci,
  startingScoreCp,
}: {
  bestMoveUci?: string | null;
  childScoreCp: number;
  playedMoveUci?: string | null;
  startingScoreCp: number;
}): VariantMoveScore {
  const winPercentBefore = computeWinPercentFromCp(startingScoreCp);
  const winPercentAfter = computeWinPercentFromCp(
    scoreForPlayerAfterOpponentToMove(childScoreCp),
  );
  return {
    accuracy:
      areVariantUciMovesEqual(playedMoveUci, bestMoveUci)
        ? 100
        : computeMoveAccuracy(winPercentBefore, winPercentAfter),
    winPercentAfter,
    winPercentBefore,
  };
}

export function scoreVariantLine(moves: VariantMoveScore[]): VariantLineScore {
  const accuracy =
    moves.length > 0
      ? Math.round((moves.reduce((sum, move) => sum + move.accuracy, 0) / moves.length) * 10) / 10
      : 0;
  return { accuracy, moves };
}

export function compareVariantLineAccuracies({
  originalAccuracy,
  userAccuracy,
}: {
  originalAccuracy: number | null;
  userAccuracy: number | null;
}) {
  return {
    originalAccuracy,
    outplayedOriginal:
      userAccuracy !== null &&
      originalAccuracy !== null &&
      userAccuracy >= originalAccuracy + 2,
    userAccuracy,
  };
}
