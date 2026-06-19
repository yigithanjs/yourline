// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { replayVariantLine, replayVariantPgn } from "@/lib/variants/ffish-runtime";
import { selectRandomVariantMoments } from "@/lib/variants/variant-moment-selection";

const fixturePgn = readFileSync(
  path.join(process.cwd(), "tests/fixtures/rating-sparring-atomic.pgn"),
  "utf8",
);
const wasmBinary = readFileSync(
  path.join(process.cwd(), "node_modules/ffish-es6/ffish.wasm"),
);

describe("Atomic variant rules runtime", () => {
  it("replays a fixed real Lichess Atomic game and selects four playable moments", async () => {
    const replay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "atomic",
      wasmBinary,
    });

    expect(replay.headers.Variant).toBe("Atomic");
    expect(replay.headers.Site).toBe("https://lichess.org");
    expect(replay.headers.White).toBe("AtomicFixtureWhite");
    expect(replay.headers.Black).toBe("AtomicFixtureBlack");
    expect(replay.movesUci).toHaveLength(54);
    expect(replay.moves).toHaveLength(replay.movesUci.length);
    expect(replay.fens).toHaveLength(replay.movesUci.length + 1);
    expect(replay.moves[0]).toMatchObject({
      fenBefore: replay.fens[0],
      fenAfter: replay.fens[1],
      ply: 1,
      san: expect.any(String),
      uci: replay.movesUci[0],
    });
    expect(replay.moves.at(-1)?.fenAfter).toBe(replay.finalFen);
    expect(replay.moments).toHaveLength(replay.movesUci.length);
    expect(replay.finalFen).toMatch(/ b | w /);

    const selected = selectRandomVariantMoments(replay.moments, {
      random: () => 0.25,
      trainSide: "black",
    });

    expect(selected).toHaveLength(4);
    expect(selected.every((moment) => moment.sideToMove === "black")).toBe(true);
    expect(selected.every((moment) => moment.legalMoveCount > 0)).toBe(true);
    expect(selected.every((moment) => moment.masterLineUci.length >= 4)).toBe(true);
    expect(selected.every((moment) => moment.ply >= 12)).toBe(true);
  });

  it("replays a divergent Atomic line with ffish SAN and one FEN per cursor step", async () => {
    const replay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "atomic",
      wasmBinary,
    });
    const anchor = replay.moments[10];
    const line = await replayVariantLine({
      fen: anchor.fen,
      movesUci: anchor.masterLineUci.slice(0, 5),
      variant: "atomic",
      wasmBinary,
    });

    expect(line.moves).toHaveLength(5);
    expect(line.fens).toHaveLength(6);
    expect(line.fens[0]).toBe(anchor.fen);
    expect(line.moves.every((move) => move.san !== move.uci)).toBe(true);
    expect(line.moves.map((move) => move.fenAfter)).toEqual(line.fens.slice(1));
    expect(line.finalFen).toBe(line.fens.at(-1));
  });
});
