import type { ChessMoveSoundType } from "@/lib/chess-move-sound";
import type { VariantSide } from "@/lib/variants/variant-runtime-types";

export type VariantPresentationMove = {
  san: string;
  side: "opponent" | "user";
  uci: string;
};

export type VariantMoveRow = {
  black?: string;
  moveNumber: number;
  white?: string;
};

export type VariantRatingSparringPresentationHooks = {
  resolveMoveSound: (san: string) => ChessMoveSoundType;
  resolveReplyDelayMs: (elapsedMs: number) => number;
};

export function buildVariantMoveRows(
  startingSide: VariantSide,
  moves: VariantPresentationMove[],
  requiredUserMoves: number,
): VariantMoveRow[] {
  const rows: VariantMoveRow[] = [];
  let side = startingSide;
  let row: VariantMoveRow = { moveNumber: 1 };
  for (const move of moves) {
    if (side === "white" && row.black) {
      rows.push(row);
      row = { moveNumber: rows.length + 1 };
    }
    row[side] = move.san;
    side = side === "white" ? "black" : "white";
    if (side === "white") {
      rows.push(row);
      row = { moveNumber: rows.length + 1 };
    }
  }
  if (row.white || row.black) rows.push(row);
  while (rows.length < requiredUserMoves) {
    rows.push({ moveNumber: rows.length + 1 });
  }
  return rows.slice(0, requiredUserMoves);
}
