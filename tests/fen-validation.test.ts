import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { safeLoadFen, validateFen } from "@/lib/fen-validation";

describe("fen validation", () => {
  it("accepts valid FEN", () => {
    const result = validateFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    expect(result.ok).toBe(true);
  });

  it("normalizes repeated one empty-square runs", () => {
    const result = validateFen(
      "4k3/11111111/11111111/11111111/11111111/11111111/11111111/4K3 w - - 0 1",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toBe("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
    }
  });

  it("normalizes adjacent digit runs inside mixed FEN ranks", () => {
    const result = validateFen("rnbqkbnr/pppppppp/11111111/8/3P1111/8/PPP1PPPP/RNBQKBNR b KQkq - 0 2");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toBe("rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 2");
    }
  });

  it("rejects invalid FEN", () => {
    const result = validateFen("invalid fen");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_FEN");
    }
  });

  it("safeLoadFen protects chess.load callers", () => {
    const chess = new Chess();
    expect(safeLoadFen(chess, "invalid fen")).toBe(false);
    expect(
      safeLoadFen(
        chess,
        "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      ),
    ).toBe(true);
  });
});
