import { replayVariantLine } from "@/lib/variants/ffish-runtime";
import { areVariantUciMovesEqual } from "@/lib/variants/variant-move";
import {
  areVariantMoveSequencesEqual,
  buildVariantVariationId,
  type VariantVariationLine,
} from "@/lib/variants/variant-rating-sparring-session-core";
import type {
  SupportedVariant,
  VariantLegalMove,
  VariantReplayMove,
  VariantSide,
} from "@/lib/variants/variant-runtime-types";

export function buildVariantExactGameMoveAnnotations({
  fullGameMoves,
  lineMoves,
  startPly,
  trainSide,
}: {
  fullGameMoves: VariantReplayMove[];
  lineMoves: VariantReplayMove[];
  startPly: number;
  trainSide: VariantSide;
}): Map<number, string> {
  const annotations = new Map<number, string>();
  let matchesHistoricalPrefix = true;
  lineMoves.forEach((move, offset) => {
    const gameMove = fullGameMoves[startPly + offset];
    matchesHistoricalPrefix =
      matchesHistoricalPrefix &&
      Boolean(gameMove && areVariantUciMovesEqual(move.uci, gameMove.uci));
    if (
      matchesHistoricalPrefix &&
      move.side === trainSide &&
      gameMove
    ) {
      annotations.set(
        startPly + offset + 1,
        "You played the exact same move as in the game.",
      );
    }
  });
  return annotations;
}

export async function buildVariantAnalysisBranch<
  TMove extends VariantReplayMove = VariantReplayMove,
>({
  anchorPly,
  baseFen,
  currentLineId,
  cursor,
  existingLines,
  normalizeReplayMoves,
  selectedMove,
  sourceMoves,
  variant,
  wasmBinary,
}: {
  anchorPly: number;
  baseFen: string;
  currentLineId: string | null;
  cursor: number;
  existingLines: VariantVariationLine<TMove>[];
  normalizeReplayMoves?: (moves: VariantReplayMove[]) => TMove[];
  selectedMove: VariantLegalMove;
  sourceMoves: TMove[];
  variant: SupportedVariant;
  wasmBinary?: Uint8Array;
}) {
  const candidateMoves = [...sourceMoves.slice(0, cursor), selectedMove];
  const anchor = { section: "fullgame" as const, ply: anchorPly };
  const duplicate = existingLines.find(
    (line) =>
      line.id !== currentLineId &&
      areVariantMoveSequencesEqual(line.moves, candidateMoves),
  );
  const lineId = duplicate
    ? duplicate.id
    : !currentLineId || cursor < sourceMoves.length
      ? buildVariantVariationId(anchor, candidateMoves)
      : currentLineId;
  const replay = await replayVariantLine({
    fen: baseFen,
    movesUci: candidateMoves.map((move) => move.uci),
    variant,
    wasmBinary,
  });
  const moves = normalizeReplayMoves ? normalizeReplayMoves(replay.moves) : (replay.moves as TMove[]);

  return {
    anchor,
    baseFen,
    finalFen: replay.finalFen,
    lineId,
    moves,
  };
}
