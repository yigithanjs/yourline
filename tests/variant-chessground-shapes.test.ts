import { describe, expect, it } from "vitest";

import { STOCKFISH_BEST_MOVE_BRUSH } from "@/lib/chessground-best-move-arrow";
import {
  variantBestMoveShape,
  variantReplayMoveShape,
} from "@/lib/variants/variant-chessground-shapes";
import type { VariantReplayMove } from "@/lib/variants/variant-runtime-types";

describe("variant Chessground shapes", () => {
  it("renders Fairy board moves as best-move arrows", () => {
    expect(
      variantBestMoveShape(
        { from: "e2", kind: "board", promotion: null, san: "e4", to: "e4", uci: "e2e4" },
        "white",
      ),
    ).toEqual({
      brush: STOCKFISH_BEST_MOVE_BRUSH,
      dest: "e4",
      orig: "e2",
    });
  });

  it("renders Fairy and user-line drops as translucent Chessground auto-pieces", () => {
    expect(
      variantBestMoveShape({ kind: "drop", role: "knight", san: "N@f7+", to: "f7", uci: "N@f7" }, "white"),
    ).toEqual({
      orig: "f7",
      piece: { color: "white", role: "knight", scale: 1 },
    });
    expect(
      variantReplayMoveShape(
        {
          fenAfter: "after",
          fenBefore: "before",
          kind: "drop",
          ply: 18,
          role: "pawn",
          san: "P@f7+",
          side: "white",
          to: "f7",
          uci: "P@f7",
        },
        "unused-for-drop",
      ),
    ).toEqual({
      orig: "f7",
      piece: { color: "white", role: "pawn", scale: 1 },
    });
  });

  it("uses distinct scales so overlapping drop sources remain visible", () => {
    const drop: VariantReplayMove = {
      fenAfter: "after",
      fenBefore: "before",
      kind: "drop" as const,
      ply: 18,
      role: "pawn" as const,
      san: "P@f7+",
      side: "white" as const,
      to: "f7",
      uci: "P@f7",
    };
    expect(variantReplayMoveShape(drop, "game", 1).piece?.scale).toBe(1);
    expect(variantReplayMoveShape(drop, "user", 0.72).piece?.scale).toBe(0.72);
    expect(
      variantBestMoveShape(
        { kind: "drop", role: "pawn", san: "P@f7+", to: "f7", uci: "P@f7" },
        "white",
        0.48,
      ).piece?.scale,
    ).toBe(0.48);
  });
});
