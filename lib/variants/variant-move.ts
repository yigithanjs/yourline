import type {
  VariantBoardMove,
  VariantBoardReplayMove,
  VariantDropMove,
  VariantMove,
  VariantPocketRole,
  VariantReplayMove,
  VariantSquare,
} from "@/lib/variants/variant-runtime-types";

const BOARD_MOVE_PATTERN = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i;
const DROP_MOVE_PATTERN = /^([pnbrq])@([a-h][1-8])$/i;

const DROP_ROLE_BY_PIECE = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
} as const satisfies Record<string, VariantPocketRole>;

export function parseVariantMove(value: string): VariantMove | null {
  const trimmed = value.trim();
  const boardMatch = trimmed.match(BOARD_MOVE_PATTERN);
  if (boardMatch?.[1] && boardMatch[2]) {
    const promotion = boardMatch[3]?.toLowerCase() ?? null;
    return {
      kind: "board",
      from: boardMatch[1].toLowerCase() as VariantSquare,
      promotion,
      to: boardMatch[2].toLowerCase() as VariantSquare,
      uci: `${boardMatch[1]}${boardMatch[2]}${promotion ?? ""}`.toLowerCase(),
    };
  }

  const dropMatch = trimmed.match(DROP_MOVE_PATTERN);
  if (dropMatch?.[1] && dropMatch[2]) {
    const piece = dropMatch[1].toLowerCase() as keyof typeof DROP_ROLE_BY_PIECE;
    const role = DROP_ROLE_BY_PIECE[piece];
    if (!role) return null;
    const to = dropMatch[2].toLowerCase() as VariantSquare;
    return {
      kind: "drop",
      role,
      to,
      uci: `${piece.toUpperCase()}@${to}`,
    };
  }

  return null;
}

export function normalizeVariantUci(value: string): string {
  return parseVariantMove(value)?.uci ?? value.trim().toLowerCase();
}

export function areVariantUciMovesEqual(
  left: string | null | undefined,
  right: string | null | undefined,
) {
  return Boolean(left && right && normalizeVariantUci(left) === normalizeVariantUci(right));
}

export function isVariantBoardMove<T extends VariantMove>(move: T): move is T & VariantBoardMove {
  return move.kind === "board";
}

export function isVariantDropMove<T extends VariantMove>(move: T): move is T & VariantDropMove {
  return move.kind === "drop";
}

export function variantMoveLastMoveSquares(move: VariantMove): VariantSquare[] {
  return move.kind === "board" ? [move.from, move.to] : [move.to];
}

export function requireVariantBoardReplayMoves(
  moves: readonly VariantReplayMove[],
  context: string,
): VariantBoardReplayMove[] {
  const boardMoves: VariantBoardReplayMove[] = [];
  for (const move of moves) {
    if (!isVariantBoardMove(move)) {
      throw new Error(`${context} unexpectedly contained a drop move.`);
    }
    boardMoves.push(move);
  }
  return boardMoves;
}
