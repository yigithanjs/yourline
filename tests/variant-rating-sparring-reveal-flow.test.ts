// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { replayVariantPgn } from "@/lib/variants/ffish-runtime";
import {
  buildVariantAnalysisBranch,
  buildVariantExactGameMoveAnnotations,
} from "@/lib/variants/variant-rating-sparring-reveal-flow";
import type { VariantDropLegalMove } from "@/lib/variants/variant-runtime-types";

const fixturePgn = readFileSync(
  path.join(process.cwd(), "tests/fixtures/rating-sparring-crazyhouse.pgn"),
  "utf8",
);
const wasmBinary = readFileSync(
  path.join(process.cwd(), "node_modules/ffish-es6/ffish.wasm"),
);

describe("shared variant Rating Sparring reveal flow", () => {
  it("annotates only trainee moves that match the normalized historical continuation", async () => {
    const replay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "crazyhouse",
      wasmBinary,
    });
    const dropIndex = replay.moves.findIndex((move) => move.kind === "drop");
    const drop = replay.moves[dropIndex];
    expect(drop?.kind).toBe("drop");
    if (!drop) return;

    const annotations = buildVariantExactGameMoveAnnotations({
      fullGameMoves: replay.moves,
      lineMoves: [{ ...drop, uci: drop.uci.toLowerCase() }],
      startPly: dropIndex,
      trainSide: drop.side,
    });

    expect(annotations.get(dropIndex + 1)).toBe(
      "You played the exact same move as in the game.",
    );
    expect(
      buildVariantExactGameMoveAnnotations({
        fullGameMoves: replay.moves,
        lineMoves: [{ ...drop, uci: drop.uci.toLowerCase() }],
        startPly: dropIndex,
        trainSide: drop.side === "white" ? "black" : "white",
      }).size,
    ).toBe(0);
  });

  it("stops annotating trainee moves after the line diverges from the game", async () => {
    const replay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "crazyhouse",
      wasmBinary,
    });
    const startPly = replay.moves.findIndex(
      (move, index) =>
        move.side === replay.moves[index + 2]?.side &&
        replay.moves[index + 1] &&
        replay.moves[index + 2],
    );
    const originalFirst = replay.moves[startPly];
    const originalReply = replay.moves[startPly + 1];
    const laterTraineeMove = replay.moves[startPly + 2];
    expect(originalFirst && originalReply && laterTraineeMove).toBeTruthy();
    if (!originalFirst || !originalReply || !laterTraineeMove) return;

    const annotations = buildVariantExactGameMoveAnnotations({
      fullGameMoves: replay.moves,
      lineMoves: [
        { ...originalFirst, uci: originalFirst.uci === "a1a2" ? "a1a3" : "a1a2" },
        originalReply,
        laterTraineeMove,
      ],
      startPly,
      trainSide: originalFirst.side,
    });

    expect(annotations.size).toBe(0);
  });

  it("builds and reuses a Crazyhouse analysis branch containing a drop", async () => {
    const replay = await replayVariantPgn({
      pgn: fixturePgn,
      variant: "crazyhouse",
      wasmBinary,
    });
    const dropIndex = replay.moves.findIndex((move) => move.kind === "drop");
    const drop = replay.moves[dropIndex];
    expect(drop?.kind).toBe("drop");

    const first = await buildVariantAnalysisBranch({
      anchorPly: dropIndex,
      baseFen: replay.fens[dropIndex],
      currentLineId: null,
      cursor: 0,
      existingLines: [],
      selectedMove: drop as VariantDropLegalMove,
      sourceMoves: [],
      variant: "crazyhouse",
      wasmBinary,
    });
    const second = await buildVariantAnalysisBranch({
      anchorPly: dropIndex,
      baseFen: replay.fens[dropIndex],
      currentLineId: null,
      cursor: 0,
      existingLines: [{ id: first.lineId, kind: "analysis", moves: first.moves }],
      selectedMove: drop as VariantDropLegalMove,
      sourceMoves: [],
      variant: "crazyhouse",
      wasmBinary,
    });

    expect(first.moves[0]).toMatchObject({ kind: "drop", uci: "P@d2" });
    expect(second.lineId).toBe(first.lineId);
    expect(first.finalFen).toBe(second.finalFen);
  });
});
