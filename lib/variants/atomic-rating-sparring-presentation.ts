import type { ChessMoveSoundType } from "@/lib/chess-move-sound";
import {
  buildVariantMoveRows,
  type VariantMoveRow,
  type VariantPresentationMove,
  type VariantRatingSparringPresentationHooks,
} from "@/lib/variants/variant-rating-sparring-presentation";

export const ATOMIC_MIN_REPLY_DELAY_MS = 800;

export type AtomicPresentationMove = VariantPresentationMove;
export type AtomicMoveRow = VariantMoveRow;

export function buildAtomicMoveRows(
  startingSide: "white" | "black",
  moves: AtomicPresentationMove[],
  requiredUserMoves: number,
): AtomicMoveRow[] {
  return buildVariantMoveRows(startingSide, moves, requiredUserMoves);
}

export function resolveAtomicMoveSound(san: string): ChessMoveSoundType {
  if (san.includes("x")) return "explosion";
  if (/[+#]$/.test(san)) return "check";
  return "move";
}

export function resolveAtomicReplyDelayMs(elapsedMs: number): number {
  return Math.max(0, ATOMIC_MIN_REPLY_DELAY_MS - Math.max(0, elapsedMs));
}

export const ATOMIC_RATING_SPARRING_PRESENTATION = {
  resolveMoveSound: resolveAtomicMoveSound,
  resolveReplyDelayMs: resolveAtomicReplyDelayMs,
} satisfies VariantRatingSparringPresentationHooks;

export function resolveAtomicSummaryEndedEarly(params: {
  endedByUser: boolean;
  terminalPosition: boolean;
}): boolean {
  return params.endedByUser && !params.terminalPosition;
}
