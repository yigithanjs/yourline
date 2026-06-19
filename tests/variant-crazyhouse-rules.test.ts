// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createVariantRulesSession,
  replayVariantLine,
  replayVariantPgn,
} from "@/lib/variants/ffish-runtime";
import { isVariantDropMove } from "@/lib/variants/variant-move";

const fixturePgn = readFileSync(
  path.join(process.cwd(), "tests/fixtures/rating-sparring-crazyhouse.pgn"),
  "utf8",
);
const wasmBinary = readFileSync(
  path.join(process.cwd(), "node_modules/ffish-es6/ffish.wasm"),
);

describe("Crazyhouse variant rules runtime", () => {
  it("replays a fixed real Lichess game with typed drop moves", async () => {
    const replay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "crazyhouse",
      wasmBinary,
    });
    const drops = replay.moves.filter(isVariantDropMove);

    expect(replay.headers.Variant).toBe("Crazyhouse");
    expect(replay.headers.White).toBe("CrazyhouseFixtureWhite");
    expect(replay.headers.Black).toBe("CrazyhouseFixtureBlack");
    expect(drops.map((move) => move.uci)).toEqual(["P@d2", "P@g2", "R@f1", "N@d6", "Q@d1"]);
    expect(drops.map((move) => move.role)).toEqual(["pawn", "pawn", "rook", "knight", "queen"]);
    expect(drops.every((move) => !("from" in move))).toBe(true);
    expect(replay.fens).toHaveLength(replay.moves.length + 1);
    expect(replay.moves.at(-1)?.fenAfter).toBe(replay.finalFen);
  });

  it("replays every supported Crazyhouse pocket role", async () => {
    const bishopDropPgn = `[Event "Crazyhouse bishop drop fixture"]
[Variant "Crazyhouse"]

1. e4 d5 2. exd5 Qxd5 3. Bc4 Qxc4 4. d3 B@e6 *`;
    const fixtureReplay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "crazyhouse",
      wasmBinary,
    });
    const bishopReplay = await replayVariantPgn({
      pgn: bishopDropPgn,
      variant: "crazyhouse",
      wasmBinary,
    });
    const roles = new Set(
      [...fixtureReplay.moves, ...bishopReplay.moves]
        .filter(isVariantDropMove)
        .map((move) => move.role),
    );

    expect(roles).toEqual(new Set(["pawn", "knight", "bishop", "rook", "queen"]));
  });

  it("exposes pocket counts and legal typed drops from a rules session", async () => {
    const session = await createVariantRulesSession({
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[N] w KQkq - 0 1",
      variant: "crazyhouse",
      wasmBinary,
    });

    try {
      expect(session.pockets()).toEqual({
        black: { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 },
        white: { pawn: 0, knight: 1, bishop: 0, rook: 0, queen: 0 },
      });

      const drops = session.legalMoves().filter(isVariantDropMove);
      expect(drops.length).toBeGreaterThan(0);
      expect(drops.every((move) => move.role === "knight")).toBe(true);
      expect(drops.every((move) => !("from" in move))).toBe(true);
      expect(session.legalDrops()).toEqual({
        pawn: [],
        knight: drops.map((move) => move.to),
        bishop: [],
        rook: [],
        queen: [],
      });
    } finally {
      session.dispose();
    }
  });

  it("preserves promoted-piece markers and returns captured promoted pieces as pawns", async () => {
    const promotedFen = "k7/8/8/8/8/8/4Q~3/4r1K1[] b - - 0 1";
    const session = await createVariantRulesSession({
      fen: promotedFen,
      variant: "crazyhouse",
      wasmBinary,
    });

    try {
      expect(session.fen()).toBe(promotedFen);
      expect(session.applyMove("e1e2")).toBe(true);
      expect(session.fen()).not.toContain("~");
      expect(session.pockets().black).toEqual({
        pawn: 1,
        knight: 0,
        bishop: 0,
        rook: 0,
        queen: 0,
      });
    } finally {
      session.dispose();
    }
  });

  it("replays a line containing a drop and preserves its FEN cursor", async () => {
    const replay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "crazyhouse",
      wasmBinary,
    });
    const dropIndex = replay.moves.findIndex((move) => move.kind === "drop");
    const line = await replayVariantLine({
      fen: replay.fens[dropIndex],
      movesUci: replay.movesUci.slice(dropIndex, dropIndex + 3),
      variant: "crazyhouse",
      wasmBinary,
    });

    expect(line.moves[0]).toMatchObject({ kind: "drop", role: "pawn", to: "d2", uci: "P@d2" });
    expect(line.fens).toHaveLength(line.moves.length + 1);
    expect(line.finalFen).toBe(line.fens.at(-1));
  });
});
