import { describe, expect, it } from "vitest";
import { makePgn } from "chessops/pgn";
import { parseUci } from "chessops/util";
import {
  addMove,
  indexGame,
  readBook,
  variants,
  variantName,
} from "../lib/analysis-book";

describe("analysis collections", () => {
  it.each(variants)("starts and round-trips %s", (v) => {
    const game = readBook('[Variant "' + v + '"]\n\n*')[0];
    expect(variantName(game)).toBe(v);
    const position = indexGame(game).root.pos;
    expect(position.isEnd()).toBe(false);
    expect(indexGame(readBook(makePgn(game))[0]).root.pos.toSetup()).toEqual(
      position.toSetup(),
    );
  });
  it("keeps games, comments, nested variations and new replies separate", () => {
    const games = readBook(
      '1. e4 e5 *\n\n[Variant "Atomic"]\n\n1. e4 (1. d4 d5 (1... Nf6 {[%cal Gg8f6]})) f6 *',
    );
    expect(games).toHaveLength(2);
    const study = indexGame(games[1]);
    const fork = study.root.next[1];
    expect(fork.next).toHaveLength(2);
    expect(study.annotations[fork.next[1].id]).toContain("Gg8f6");
    expect(addMove(fork, parseUci("g8f6")!)).toBe(fork.next[1].node);
    addMove(fork, parseUci("e7e6")!);
    expect(
      indexGame(readBook(makePgn(games[1]))[0]).root.next[1].next,
    ).toHaveLength(3);
    expect(makePgn(games[0])).not.toContain("e6");
  });
  it("applies explosions, drops, forced captures and terminal states", () => {
    const play = (v: string, s: string) =>
      indexGame(readBook('[Variant "' + v + '"]\n\n' + s)[0]).end.pos;
    expect(play("Atomic", "1.e4 d5 2.exd5 *").board.get(35)).toBeUndefined();
    expect(
      play("Crazyhouse", "1.e4 d5 2.exd5 Qxd5 3.P@e4 *").board.get(28)?.role,
    ).toBe("pawn");
    expect(() => play("Antichess", "1.e4 d5 2.Nf3 *")).toThrow();
    expect(() => play("Atomic", "1.e5 *")).toThrow();
  });
  it("rejects oversized collections and unrecognized rules", () => {
    expect(() => readBook("1.e4 *\n\n".repeat(501))).toThrow();
    expect(() => variantName(readBook('[Variant "Duck"]\n\n*')[0])).toThrow();
  });
});
