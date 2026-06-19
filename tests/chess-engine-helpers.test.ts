import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  buildLegalUciSetForFen,
  isUciLegalForFen,
  parseBestMove,
  parseUciMove,
  toDests,
} from "@/lib/chess-engine-helpers";

describe("chess engine helpers", () => {
  it("parses bestmove lines into lowercase UCI", () => {
    expect(parseBestMove("bestmove E2E4 ponder e7e5")).toBe("e2e4");
    expect(parseBestMove("info depth 18")).toBeNull();
    expect(parseBestMove("bestmove (none)")).toBeNull();
  });

  it("parses UCI moves with optional promotion", () => {
    expect(parseUciMove("E7E8Q")).toEqual({ from: "e7", to: "e8", promotion: "q" });
    expect(parseUciMove("e2e4")).toEqual({ from: "e2", to: "e4", promotion: undefined });
    expect(parseUciMove("bad")).toBeNull();
  });

  it("builds legal move sets for a fen and validates UCI membership", () => {
    const legalMoves = buildLegalUciSetForFen(new Chess().fen());
    expect(legalMoves.has("e2e4")).toBe(true);
    expect(isUciLegalForFen("e2e4", legalMoves)).toBe(true);
    expect(isUciLegalForFen("e2e5", legalMoves)).toBe(false);
  });

  it("builds chessground destinations from the current position", () => {
    const chess = new Chess();
    const dests = toDests(chess);
    expect(dests.get("e2")).toContain("e4");
    expect(dests.get("g1")).toContain("f3");
  });
});
