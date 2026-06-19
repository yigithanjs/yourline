import { describe, expect, it, vi } from "vitest";

import {
  applyVariantLegalMove,
  areVariantMoveSequencesEqual,
  buildVariantVariationId,
  chooseVariantBoardMove,
  chooseVariantDropMove,
  chooseVariantEngineReply,
  oppositeVariantSide,
  resolveVariantEditableBranchLineId,
  resolveVariantHistoricalContinuation,
  toVariantBoardDests,
  variantAnchorKey,
} from "@/lib/variants/variant-rating-sparring-session-core";
import type {
  VariantLegalMove,
  VariantRulesSession,
} from "@/lib/variants/variant-runtime-types";

const legalMoves: VariantLegalMove[] = [
  { from: "e2", kind: "board", promotion: null, san: "e4", to: "e4", uci: "e2e4" },
  { from: "a7", kind: "board", promotion: "q", san: "a8=Q", to: "a8", uci: "a7a8q" },
  { from: "a7", kind: "board", promotion: "n", san: "a8=N", to: "a8", uci: "a7a8n" },
  { kind: "drop", role: "knight", san: "N@f7+", to: "f7", uci: "N@f7" },
];

describe("shared variant Rating Sparring session primitives", () => {
  it("maps board destinations without treating drops as board moves", () => {
    const dests = toVariantBoardDests(legalMoves);

    expect(dests.get("e2")).toEqual(["e4"]);
    expect(dests.get("a7")).toEqual(["a8"]);
    expect(dests.has("N@" as never)).toBe(false);
  });

  it("selects board promotions and Crazyhouse drops through separate typed paths", () => {
    expect(chooseVariantBoardMove(legalMoves, "a7", "a8")?.uci).toBe("a7a8q");
    expect(chooseVariantBoardMove(legalMoves, "a7", "a8", "n")?.uci).toBe("a7a8n");
    expect(chooseVariantDropMove(legalMoves, "knight", "f7")).toMatchObject({
      kind: "drop",
      role: "knight",
      uci: "N@f7",
    });
    expect(chooseVariantDropMove(legalMoves, "pawn", "f7")).toBeNull();
  });

  it("selects and applies engine replies according to variant drop capabilities", () => {
    expect(chooseVariantEngineReply(legalMoves, "n@f7", { drops: true })?.uci).toBe("N@f7");
    expect(chooseVariantEngineReply(legalMoves, "N@f7", { drops: false })?.uci).toBe("e2e4");

    const applyMove = vi.fn(() => true);
    expect(
      applyVariantLegalMove({ applyMove } as unknown as VariantRulesSession, legalMoves[0]),
    ).toBe(true);
    expect(applyMove).toHaveBeenCalledWith("e2e4");
  });

  it("shares stable variation anchors and side helpers", () => {
    const anchor = { section: "fullgame" as const, ply: 12 };

    expect(variantAnchorKey(anchor.ply)).toBe("fullgame:12");
    const id = buildVariantVariationId(anchor, [{ uci: "e2e4" }]);
    expect(id).toBe(buildVariantVariationId(anchor, [{ uci: "e2e4" }]));
    expect(id).not.toBe(buildVariantVariationId({ ...anchor, ply: 13 }, [{ uci: "e2e4" }]));
    expect(id).not.toBe(buildVariantVariationId(anchor, [{ uci: "N@f7" }]));
    expect(areVariantMoveSequencesEqual([{ uci: "N@f7" }], [{ uci: "N@f7" }])).toBe(true);
    expect(areVariantMoveSequencesEqual([{ uci: "N@f7" }], [{ uci: "P@f7" }])).toBe(false);
    expect(oppositeVariantSide("white")).toBe("black");
    expect(oppositeVariantSide("black")).toBe("white");
    expect(resolveVariantEditableBranchLineId("user-line", "user-line")).toBeNull();
    expect(resolveVariantEditableBranchLineId("analysis-line", "user-line")).toBe("analysis-line");
  });

  it("resolves normalized historical continuations for board and drop moves", () => {
    expect(
      resolveVariantHistoricalContinuation({
        historicalLine: ["e2e4", "e7e5"],
        playedLine: [],
        playedMoveUci: "e2e4",
      }),
    ).toEqual({
      matchedHistoricalMove: true,
      preferredReplyUci: "e7e5",
    });

    expect(
      resolveVariantHistoricalContinuation({
        historicalLine: ["P@f7", "k8f7"],
        playedLine: [],
        playedMoveUci: "p@f7",
      }),
    ).toEqual({
      matchedHistoricalMove: true,
      preferredReplyUci: "k8f7",
    });

    expect(
      resolveVariantHistoricalContinuation({
        historicalLine: ["e2e4", "e7e5", "g1f3"],
        playedLine: [{ uci: "d2d4" }, { uci: "e7e5" }],
        playedMoveUci: "g1f3",
      }),
    ).toEqual({
      matchedHistoricalMove: false,
      preferredReplyUci: null,
    });
  });
});
