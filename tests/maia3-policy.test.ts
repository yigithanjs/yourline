import { it, expect } from "vitest";
import { Chess } from "chess.js";
import {
  maia3Index,
  maia3Moves,
  maia3Tokens,
  precedingPositions,
} from "@/lib/maia2/maia3-policy";

it("keeps historical perspective and pads only the oldest board", () => {
  const c = new Chess();
  const start = c.fen();
  c.move("e4");
  const x = maia3Tokens(c.fen(), [start]);
  expect(x.length).toBe(6144);
  for (let i = 0; i < 7; i++) expect(x[12 * 96 + i * 12]).toBe(1);
  expect(x[36 * 96 + 84 + 6]).toBe(1);
  expect(x[12 * 96 + 84]).toBe(1);
  expect(x.reduce((a, b) => a + b)).toBe(256);
});
it("maps black, promotions and castling and masks illegal logits", () => {
  expect(maia3Index("e7e5", true)).toBe(796);
  expect(maia3Index("a2b1n", true)).toBe(4103);
  expect(maia3Index("e8g8", true)).toBe(262);
  const c = new Chess();
  c.move("e4");
  const y = new Float32Array(4352);
  y[0] = 100;
  y[796] = 6;
  const moves = maia3Moves(c.fen(), y);
  expect(moves[0].uci).toBe("e7e5");
  expect(moves).toHaveLength(20);
  expect(moves.reduce((a, m) => a + m.probability, 0)).toBeCloseTo(1);
});
it("stops historical context at the actual divergence", () => {
  const c = new Chess();
  const root = c.fen();
  c.move("e4");
  const branch = new Chess(c.fen());
  branch.move("c5");
  expect(precedingPositions(branch, "1. e4 e5 2. Nf3 *")).toEqual([
    root,
    c.fen(),
  ]);
  expect(precedingPositions(branch, "broken")).toEqual([c.fen()]);
});
