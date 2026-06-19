import type { ChessgroundKey } from "@/components/chessboard/chessground-runtime";
import { stableHash } from "@/lib/variation-id";
import {
  areVariantUciMovesEqual,
  isVariantBoardMove,
  isVariantDropMove,
} from "@/lib/variants/variant-move";
import type {
  VariantBoardLegalMove,
  VariantDropLegalMove,
  VariantLegalMove,
  VariantPocketRole,
  VariantReplayMove,
  VariantRulesSession,
  VariantSide,
} from "@/lib/variants/variant-runtime-types";
import type { VariantRatingSparringCapabilities } from "@/lib/variants/variant-rating-sparring-config";

export type VariantSessionStatus = "loading" | "playing" | "replying" | "scoring" | "error";
export type VariantSessionPhase = "play" | "summary" | "reveal";

export type VariantLineReplayResult<TMove extends VariantReplayMove = VariantReplayMove> = {
  finalFen: string;
  fens: string[];
  moves: TMove[];
};

export type VariantVariationLine<TMove extends VariantReplayMove = VariantReplayMove> = {
  id: string;
  kind: "user_trial" | "analysis";
  label?: string;
  moves: TMove[];
};

export type VariantVariationGroup<TMove extends VariantReplayMove = VariantReplayMove> = {
  anchor: { section: "fullgame"; ply: number };
  baseFen: string;
  lines: VariantVariationLine<TMove>[];
};

export function variantAnchorKey(ply: number): string {
  return `fullgame:${ply}`;
}

export function buildVariantVariationId(
  anchor: { section: "fullgame"; ply: number },
  moves: readonly { uci: string }[],
): string {
  const sequence = moves.map((move) => move.uci.trim()).join(",");
  return `variant_${stableHash(`${variantAnchorKey(anchor.ply)}|${sequence}`)}`;
}

export function resolveVariantEditableBranchLineId(
  currentLineId: string | null,
  immutableLineId: string,
): string | null {
  return currentLineId === immutableLineId ? null : currentLineId;
}

export function areVariantMoveSequencesEqual(
  first: readonly { uci: string }[],
  second: readonly { uci: string }[],
): boolean {
  return (
    first.length === second.length &&
    first.every((move, index) => move.uci === second[index]?.uci)
  );
}

export function resolveVariantHistoricalContinuation({
  playedLine,
  playedMoveUci,
  historicalLine,
}: {
  playedLine: readonly { uci: string }[];
  playedMoveUci: string;
  historicalLine: readonly string[];
}): {
  matchedHistoricalMove: boolean;
  preferredReplyUci: string | null;
} {
  const priorMovesMatch = playedLine.every((move, index) =>
    areVariantUciMovesEqual(move.uci, historicalLine[index]),
  );
  const matchedHistoricalMove =
    priorMovesMatch &&
    areVariantUciMovesEqual(playedMoveUci, historicalLine[playedLine.length]);

  return {
    matchedHistoricalMove,
    preferredReplyUci: matchedHistoricalMove
      ? historicalLine[playedLine.length + 1] ?? null
      : null,
  };
}

export function toVariantBoardDests(
  moves: readonly VariantLegalMove[],
): Map<ChessgroundKey, ChessgroundKey[]> {
  const dests = new Map<ChessgroundKey, ChessgroundKey[]>();
  for (const move of moves) {
    if (!isVariantBoardMove(move)) continue;
    const from = move.from as ChessgroundKey;
    const to = move.to as ChessgroundKey;
    const existing = dests.get(from) ?? [];
    if (!existing.includes(to)) existing.push(to);
    dests.set(from, existing);
  }
  return dests;
}

export function chooseVariantBoardMove(
  moves: readonly VariantLegalMove[],
  from: ChessgroundKey,
  to: ChessgroundKey,
  promotion?: string,
): VariantBoardLegalMove | null {
  const candidates = moves.filter(
    (move): move is VariantBoardLegalMove =>
      isVariantBoardMove(move) && move.from === from && move.to === to,
  );
  if (!candidates.length) return null;
  if (promotion) {
    const selected = candidates.find((move) => move.promotion === promotion);
    if (selected) return selected;
  }
  return candidates.find((move) => move.promotion === "q") ?? candidates[0] ?? null;
}

export function chooseVariantDropMove(
  moves: readonly VariantLegalMove[],
  role: VariantPocketRole,
  to: ChessgroundKey,
): VariantDropLegalMove | null {
  return moves.find(
    (move): move is VariantDropLegalMove =>
      isVariantDropMove(move) && move.role === role && move.to === to,
  ) ?? null;
}

export function chooseVariantEngineReply(
  moves: readonly VariantLegalMove[],
  bestMoveUci: string | null,
  capabilities: Pick<VariantRatingSparringCapabilities, "drops">,
): VariantLegalMove | null {
  const eligibleMoves = capabilities.drops ? moves : moves.filter(isVariantBoardMove);
  return (
    eligibleMoves.find((move) => areVariantUciMovesEqual(move.uci, bestMoveUci)) ??
    eligibleMoves[0] ??
    null
  );
}

export function applyVariantLegalMove(
  rules: VariantRulesSession,
  move: VariantLegalMove,
): boolean {
  return rules.applyMove(move.uci);
}

export function oppositeVariantSide(side: VariantSide): VariantSide {
  return side === "white" ? "black" : "white";
}
