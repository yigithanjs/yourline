import { createRef, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AnalysisBoardNotationPanel } from "@/components/analysis-board/analysis-board-notation-panel";
import { importAnalysisBoardPgn } from "@/lib/analysis-board-pgn";
import {
  analysisBoardAnchorKey,
  analysisBoardMainAnnotationKey,
  analysisBoardMoveIndexLabel,
  buildAnalysisBoardMoveRows,
  buildAnalysisBoardNotationTree,
  type AnalysisBoardMove,
  type AnalysisBoardVariationGroup,
} from "@/lib/analysis-board-notation";

const START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function move(san: string, from: string, to: string): AnalysisBoardMove {
  return { san, from, to };
}

const labels = {
  cancel: "Cancel",
  analysisComplete: "Analysis complete",
  dismiss: "Dismiss",
  analyzingProgress: "Analyzing",
  moveProgress: "Move",
  elapsed: "Elapsed",
  eta: "ETA",
  returnToMainline: "return to original game",
  noMovesYet: "No moves yet",
  rightClickToAnnotate: "Right click to annotate",
};

describe("analysis-board-notation", () => {
  it("builds move rows from the root side to move", () => {
    const rows = buildAnalysisBoardMoveRows(
      [
        move("e4", "e2", "e4"),
        move("e5", "e7", "e5"),
        move("Nf3", "g1", "f3"),
      ],
      START_FEN,
    );

    expect(rows).toEqual([
      {
        moveNumber: 1,
        white: { ply: 1, san: "e4" },
        black: { ply: 2, san: "e5" },
      },
      {
        moveNumber: 2,
        white: { ply: 3, san: "Nf3" },
      },
    ]);
  });

  it("merges shared variation prefixes into a nested notation tree", () => {
    const variationGroups: Record<string, AnalysisBoardVariationGroup> = {
      [analysisBoardAnchorKey(1)]: {
        anchorPly: 1,
        lines: [
          {
            id: "line-b",
            moves: [
              move("c5", "c7", "c5"),
              move("Nf3", "g1", "f3"),
              move("d6", "d7", "d6"),
            ],
          },
          {
            id: "line-a",
            moves: [
              move("c5", "c7", "c5"),
              move("Nf3", "g1", "f3"),
              move("Nc6", "b8", "c6"),
            ],
          },
        ],
      },
    };

    const tree = buildAnalysisBoardNotationTree({
      rootFen: START_FEN,
      mainlineMoves: [move("e4", "e2", "e4"), move("e5", "e7", "e5")],
      variationGroups,
    });

    const e4 = tree.root.children[0];
    const c5 = e4?.children[1];
    const nf3 = c5?.children[0];

    expect(e4?.san).toBe("e4");
    expect(e4?.children.map((node) => node.san)).toEqual(["e5", "c5"]);
    expect(c5?.children.map((node) => node.san)).toEqual(["Nf3"]);
    expect(nf3?.children.map((node) => node.san)).toEqual(["d6", "Nc6"]);
  });

  it("formats move indexes from black-to-move root positions", () => {
    const tree = buildAnalysisBoardNotationTree({
      rootFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      mainlineMoves: [move("c5", "c7", "c5"), move("Nf3", "g1", "f3")],
      variationGroups: {},
    });

    expect(analysisBoardMoveIndexLabel(1, tree)).toBe("1...");
    expect(analysisBoardMoveIndexLabel(2, tree)).toBe("2.");
  });

  it("renders Lichess-style branch and inline sideline tags", () => {
    const tree = buildAnalysisBoardNotationTree({
      rootFen: START_FEN,
      mainlineMoves: [
        move("e4", "e2", "e4"),
        move("e5", "e7", "e5"),
        move("Nf3", "g1", "f3"),
      ],
      variationGroups: {
        [analysisBoardAnchorKey(1)]: {
          anchorPly: 1,
          lines: [
            {
              id: "line-a",
              moves: [
                move("c5", "c7", "c5"),
                move("Nf3", "g1", "f3"),
              ],
            },
            {
              id: "line-b",
              moves: [
                move("c5", "c7", "c5"),
                move("Nc3", "b1", "c3"),
              ],
            },
          ],
        },
      },
    });

    const markup = renderToStaticMarkup(
      createElement(AnalysisBoardNotationPanel, {
        labels,
        notationTree: tree,
        notationScrollRef: createRef<HTMLDivElement>(),
        cursor: { kind: "mainline", ply: 1 },
        computerReviewByPly: {},
        annotations: {
          [analysisBoardMainAnnotationKey(1)]: "Main note",
        },
        totalMainlineMoves: 3,
        computerReviewRunning: false,
        computerReviewProgress: null,
        computerReviewPercent: 0,
        hasComputerReview: false,
        hideAnalysisCompleteBadge: false,
        onCancelComputerReview: vi.fn(),
        onDismissAnalysisComplete: vi.fn(),
        onReturnToMainline: vi.fn(),
        onOpenVariationMove: vi.fn(),
        onOpenMainlineMove: vi.fn(),
        onOpenAnnotationPrompt: vi.fn(),
      }),
    );

    expect(markup).toContain('<span data-part="lines" class="single">');
    expect(markup).toContain("<span data-part=\"branch\"></span>");
    expect(markup).toContain("<span data-part=\"inline\">");
    expect(markup).toContain("<span data-part=\"comment\"");
    expect(markup).toContain("Main note");
    expect(markup).not.toContain("delete-line");
    expect(markup.indexOf("<span data-part=\"san\">e5</span>")).toBeLessThan(
      markup.indexOf("<span data-part=\"san\">c5</span>"),
    );
  });

  it("keeps the mainline white move before its variation block", () => {
    const imported = importAnalysisBoardPgn({
      rootFen: START_FEN,
      pgnText:
        "1. d4 Nf6 2. c4 (2. Nf3 g6 3. Bf4 Bg7 4. e3 O-O 5. Bd3 d6 6. O-O Nbd7 7. Nbd2 Qe8 8. a3 (8. e4 e5 9. Be3 (9. dxe5 dxe5 10. Bg5 h6 11. Bh4 Nh5 12. Re1 Nc5 13. Bc4 a5 14. a3 Be6) 9... Ng4 10. h3 Nxe3) 8... e5 9. Bg3 e4) 2... g6 3. Nc3 Bg7 4. e4 *",
    });
    const tree = buildAnalysisBoardNotationTree({
      rootFen: START_FEN,
      mainlineMoves: imported.mainlineMoves,
      variationGroups: imported.variationGroups,
    });

    const markup = renderToStaticMarkup(
      createElement(AnalysisBoardNotationPanel, {
        labels,
        notationTree: tree,
        notationScrollRef: createRef<HTMLDivElement>(),
        cursor: { kind: "mainline", ply: 1 },
        computerReviewByPly: {},
        annotations: imported.annotations,
        totalMainlineMoves: imported.mainlineMoves.length,
        computerReviewRunning: false,
        computerReviewProgress: null,
        computerReviewPercent: 0,
        hasComputerReview: false,
        hideAnalysisCompleteBadge: false,
        onCancelComputerReview: vi.fn(),
        onDismissAnalysisComplete: vi.fn(),
        onReturnToMainline: vi.fn(),
        onOpenVariationMove: vi.fn(),
        onOpenMainlineMove: vi.fn(),
        onOpenAnnotationPrompt: vi.fn(),
      }),
    );

    expect(markup.indexOf("<span data-part=\"san\">c4</span>")).toBeLessThan(
      markup.indexOf("<span data-part=\"san\">Nf3</span>"),
    );
    expect(markup.indexOf("<span data-part=\"san\">Nf3</span>")).toBeLessThan(
      markup.indexOf("<span data-part=\"san\">g6</span>", markup.indexOf("<span data-part=\"san\">Nf3</span>")),
    );
  });

  it("preserves nested RAV order so the branch continuation stays first", () => {
    const imported = importAnalysisBoardPgn({
      rootFen: START_FEN,
      pgnText:
        "1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 (5. f4 O-O 6. Nf3 (6. e5 dxe5) 6... c5 7. dxc5 (7. d5 e6) 7... dxc5) 5... O-O *",
    });
    const tree = buildAnalysisBoardNotationTree({
      rootFen: START_FEN,
      mainlineMoves: imported.mainlineMoves,
      variationGroups: imported.variationGroups,
    });

    const e4 = tree.root.children[0]?.children[0]?.children[0]?.children[0]?.children[0]?.children[0]?.children[0];
    const d6 = e4?.children[0];
    const f4 = d6?.children.find((node) => node.san === "f4");
    const oO = f4?.children[0];
    const nf3 = oO?.children[0];
    const c5 = nf3?.children[0];
    const dxc5 = c5?.children[0];

    expect(e4?.san).toBe("e4");
    expect(d6?.children.map((node) => node.san)).toEqual(["Nf3", "f4"]);
    expect(f4?.san).toBe("f4");
    expect(oO?.san).toBe("O-O");
    expect(oO?.children.map((node) => node.san)).toEqual(["Nf3", "e5"]);
    expect(nf3?.children.map((node) => node.san)).toEqual(["c5"]);
    expect(c5?.children.map((node) => node.san)).toEqual(["dxc5", "d5"]);
    expect(dxc5?.children.map((node) => node.san)).toEqual(["dxc5"]);
  });
});
