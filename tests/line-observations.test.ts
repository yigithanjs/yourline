import { describe, expect, it } from "vitest";
import { firstLineObservation } from "@/lib/line-observations";

describe("historical line observations", () => {
  it("explains a blocked diagonal without assuming intent", () => {
    expect(firstLineObservation("6k1/6b1/8/8/8/4B3/8/R5K1 w - - 0 1", [{ uci: "e3d4" }]))
      .toEqual({ index: 0, text: "Bd4 blocks the diagonal between the bishop on g7 and the rook on a1." });
  });
  it("does not claim an already blocked diagonal", () => {
    expect(firstLineObservation("rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4", [{ uci: "c1d2" }])).toBeNull();
  });
  it("identifies a discovered check", () => {
    expect(firstLineObservation("4k3/8/8/8/4B3/8/8/4R1K1 w - - 0 1", [{ uci: "e4d5" }])?.text)
      .toContain("rook on e1 to the king on e8");
  });
  it("finds a fork when studying Black", () => {
    expect(firstLineObservation("4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1", [{ uci: "d4c2" }])?.text)
      .toContain("rook on a1 and the king on e1");
  });
  it("skips malformed imports and illegal moves", () => {
    expect(firstLineObservation("invalid", [])).toBeNull();
    expect(firstLineObservation("4k3/8/8/8/8/8/8/4K3 w - - 0 1", [{ uci: "e1e8" }])).toBeNull();
  });
});
