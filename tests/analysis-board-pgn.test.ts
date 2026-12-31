import { describe, expect, it } from "vitest";
import { analysisFenInput, studyComment } from "@/lib/pgn-display";
import { Chess } from "chess.js";
import {
  exportAnalysisBoardPgn,
  importAnalysisBoardPgn,
  type AnalysisPgnMove,
  type AnalysisPgnVariationGroup,
} from "@/lib/analysis-board-pgn";

function buildMovesFromSan(rootFen: string, sans: string[]): AnalysisPgnMove[] {
  const chess = new Chess();
  chess.load(rootFen);
  return sans.map((san) => {
    const applied = chess.move(san);
    if (!applied) {
      throw new Error(`Failed to apply SAN ${san}`);
    }
    return {
      san: applied.san,
      from: applied.from,
      to: applied.to,
      promotion: applied.promotion ?? null,
    };
  });
}

function buildVariationLineFromAnchor(params: {
  rootFen: string;
  mainlineMoves: AnalysisPgnMove[];
  anchorPly: number;
  sans: string[];
}): AnalysisPgnMove[] {
  const { rootFen, mainlineMoves, anchorPly, sans } = params;
  const chess = new Chess();
  chess.load(rootFen);
  for (let i = 0; i < anchorPly; i += 1) {
    const move = mainlineMoves[i];
    if (!move) break;
    const applied = chess.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    });
    if (!applied) {
      throw new Error("Could not replay mainline to anchor.");
    }
  }
  return sans.map((san) => {
    const applied = chess.move(san);
    if (!applied) {
      throw new Error(`Could not build variation SAN ${san}`);
    }
    return {
      san: applied.san,
      from: applied.from,
      to: applied.to,
      promotion: applied.promotion ?? null,
    };
  });
}

describe("analysis board PGN utility", () => {
  it("exports RAV anchors after parent move and skips non-representable tail anchors", () => {
    const rootFen = new Chess().fen();
    const mainlineMoves = buildMovesFromSan(rootFen, [
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "Bb5",
      "a6",
    ]);

    const variationGroups: Record<string, AnalysisPgnVariationGroup> = {
      "ply:0": {
        anchorPly: 0,
        lines: [
          {
            id: "line-root",
            moves: buildVariationLineFromAnchor({
              rootFen,
              mainlineMoves,
              anchorPly: 0,
              sans: ["d4", "d5"],
            }),
          },
        ],
      },
      "ply:1": {
        anchorPly: 1,
        lines: [
          {
            id: "line-black",
            moves: buildVariationLineFromAnchor({
              rootFen,
              mainlineMoves,
              anchorPly: 1,
              sans: ["c5", "Nf3"],
            }),
          },
        ],
      },
      "ply:6": {
        anchorPly: 6,
        lines: [
          {
            id: "line-tail",
            moves: buildVariationLineFromAnchor({
              rootFen,
              mainlineMoves,
              anchorPly: 6,
              sans: ["h4"],
            }),
          },
        ],
      },
    };

    const exported = exportAnalysisBoardPgn({
      rootFen,
      mainlineMoves,
      variationGroups,
      annotations: {},
    });

    expect(exported).toContain("1. e4");
    expect(exported).toContain("(1. d4 d5)");
    expect(exported).toContain("(1... c5 2. Nf3)");
    expect(exported).not.toContain("h4");

    const verify = new Chess();
    verify.loadPgn(exported, { strict: true });
    expect(verify.history().length).toBe(mainlineMoves.length);
  });

  it("imports nested variations and flattens them into anchor lines", () => {
    const rootFen = new Chess().fen();
    const pgn =
      "1. e4 {main} e5 (1... c5 2. Nf3 d6 {sideline} (2... Nc6 {nested})) 2. Nf3 Nc6";

    const imported = importAnalysisBoardPgn({
      pgnText: pgn,
      rootFen,
    });

    expect(imported.warnings).toHaveLength(0);
    expect(imported.mainlineMoves.map((move) => move.san)).toEqual([
      "e4",
      "e5",
      "Nf3",
      "Nc6",
    ]);

    const anchorGroup = imported.variationGroups["ply:1"];
    expect(anchorGroup).toBeDefined();
    const importedLines = (anchorGroup?.lines ?? [])
      .map((line) => line.moves.map((move) => move.san).join(" "))
      .sort();
    expect(importedLines).toEqual(["c5 Nf3 Nc6", "c5 Nf3 d6"]);

    expect(imported.annotations["main:1"]).toBe("main");
    const annotationValues = Object.values(imported.annotations);
    expect(annotationValues).toContain("sideline");
    expect(annotationValues).toContain("nested");
  });

  it("exports preserved PGN headers above movetext", () => {
    const rootFen = new Chess().fen();
    const mainlineMoves = buildMovesFromSan(rootFen, ["e4", "c5", "Nf3"]);

    const exported = exportAnalysisBoardPgn({
      rootFen,
      mainlineMoves,
      variationGroups: {},
      annotations: {},
      headers: {
        Event: "Metadata Test",
        Site: "yourline",
        White: "Alice",
        Black: "Bob",
        Result: "*",
      },
    });

    expect(exported).toContain('[Event "Metadata Test"]');
    expect(exported).toContain('[White "Alice"]');
    expect(exported).toContain("\n\n1. e4 c5 2. Nf3");

    const verify = new Chess();
    verify.loadPgn(exported, { strict: true });
    expect(verify.getHeaders().Event).toBe("Metadata Test");
    expect(verify.history()).toHaveLength(mainlineMoves.length);
  });

  it("imports movetext with en-passant e.p. suffixes", () => {
    const rootFen = new Chess().fen();
    const imported = importAnalysisBoardPgn({
      rootFen,
      pgnText: "1. e4 c5 2. e5 d5 3. exd6 e.p. Nf6",
    });

    expect(imported.mainlineMoves.map((move) => move.san)).toEqual([
      "e4",
      "c5",
      "e5",
      "d5",
      "exd6",
      "Nf6",
    ]);
  });

  it("keeps mainline while warning on malformed variation branches", () => {
    const rootFen = new Chess().fen();
    const malformed = "1. e4 e5 (2. Qh5) 2. Nf3 Nc6";

    const imported = importAnalysisBoardPgn({
      pgnText: malformed,
      rootFen,
    });

    expect(imported.mainlineMoves.map((move) => move.san)).toEqual([
      "e4",
      "e5",
      "Nf3",
      "Nc6",
    ]);
    expect(Object.keys(imported.variationGroups)).toHaveLength(0);
    expect(imported.warnings.length).toBeGreaterThan(0);
  });
});

it("exports shared prefixes once and preserves nested alternatives on reimport", () => {
  const rootFen = new Chess().fen();
  const imported = importAnalysisBoardPgn({
    rootFen,
    pgnText:
      "1. e4 e5 (1... c5 2. Nf3 (2. Nc3 Nc6 (2... e6 3. g3)) 2... d6) 2. Nf3",
  });
  const pgn = exportAnalysisBoardPgn({ rootFen, ...imported });
  expect(pgn).toContain(
    "(1... c5 2. Nf3 (2. Nc3 Nc6 (2... e6 3. g3)) 2... d6)",
  );
  expect(importAnalysisBoardPgn({ rootFen, pgnText: pgn })).toEqual(imported);
});

it("roundtrips custom black starts, glyphs, intro, arrows and result", () => {
  const rootFen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 23";
  const game = importAnalysisBoardPgn({
    rootFen,
    pgnText:
      "{Try it} 23...c5!? {[%cal Gc7c5] [%csl Re4]} (23...e5 $1) 24.Nf3$2 1-0",
  });
  const pgn = exportAnalysisBoardPgn({ rootFen, ...game });
  expect(pgn).toContain('[SetUp "1"]');
  expect(pgn).toContain('[FEN "' + rootFen + '"]');
  expect(pgn).toContain("23... c5 $5");
  expect(pgn).toContain("23... e5 $1");
  expect(pgn).toContain("Nf3 $2 1-0");
  expect(importAnalysisBoardPgn({ rootFen, pgnText: pgn })).toEqual(game);
  expect(studyComment(game.annotations["main:1"]).shapes).toHaveLength(2);
  expect(game.annotations["main:0"]).toBe("Try it");
});
it("handles partial FEN and refuses to merge multiple games", () => {
  expect(analysisFenInput("8/8/2k5/8/8/4K3/8/8_b")).toBe(
    "8/8/2k5/8/8/4K3/8/8 b - - 0 1",
  );
  expect(() =>
    importAnalysisBoardPgn({
      rootFen: new Chess().fen(),
      pgnText: "1.e4 1-0 1...e5 *",
    }),
  ).toThrow();
});
