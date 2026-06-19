import type { DrawShape } from "chessground/draw";
import type { Key } from "chessground/types";

import { STOCKFISH_BEST_MOVE_BRUSH } from "@/lib/chessground-best-move-arrow";
import type {
  VariantLegalMove,
  VariantReplayMove,
  VariantSide,
} from "@/lib/variants/variant-runtime-types";

export function variantReplayMoveShape(
  move: VariantReplayMove,
  brush: string,
  dropScale = 1,
): DrawShape {
  return move.kind === "board"
    ? { orig: move.from as Key, dest: move.to as Key, brush }
    : {
        orig: move.to as Key,
        piece: { color: move.side, role: move.role, scale: dropScale },
      };
}

export function variantBestMoveShape(
  move: VariantLegalMove,
  side: VariantSide,
  dropScale = 1,
): DrawShape {
  return move.kind === "board"
    ? {
        orig: move.from as Key,
        dest: move.to as Key,
        brush: STOCKFISH_BEST_MOVE_BRUSH,
      }
    : {
        orig: move.to as Key,
        piece: { color: side, role: move.role, scale: dropScale },
      };
}
