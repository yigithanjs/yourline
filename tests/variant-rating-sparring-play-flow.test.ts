import { describe, expect, it, vi } from "vitest";

import { runVariantPlayTurn } from "@/lib/variants/variant-rating-sparring-play-flow";
import type {
  VariantAnalysisResult,
  VariantLegalMove,
  VariantRulesSession,
} from "@/lib/variants/variant-runtime-types";

const emptyAnalysis: VariantAnalysisResult = {
  bestMoveUci: null,
  depthReached: 6,
  mateIn: null,
  scoreCp: 0,
};

function createRules(legalMoves: VariantLegalMove[]) {
  let fen = "before";
  let gameOver = false;
  const applied: string[] = [];
  const rules = {
    applyMove: vi.fn((uci: string) => {
      applied.push(uci);
      fen = applied.length === 1 ? "after-user" : "after-reply";
      return true;
    }),
    fen: () => fen,
    isGameOver: () => gameOver,
    legalMoves: () => legalMoves,
  } as unknown as VariantRulesSession;
  return { applied, rules, setGameOver: (value: boolean) => { gameOver = value; } };
}

describe("shared variant Rating Sparring play flow", () => {
  it("commits the user move before analysis completes, then applies the engine reply", async () => {
    const userMove: VariantLegalMove = {
      from: "e2", kind: "board", promotion: null, san: "e4", to: "e4", uci: "e2e4",
    };
    const reply: VariantLegalMove = {
      from: "e7", kind: "board", promotion: null, san: "e5", to: "e5", uci: "e7e5",
    };
    const { applied, rules } = createRules([reply]);
    const events: string[] = [];
    const result = await runVariantPlayTurn({
      analyze: vi.fn(async (fen) => ({ ...emptyAnalysis, bestMoveUci: fen === "after-user" ? "e7e5" : null })),
      capabilities: { drops: false },
      move: userMove,
      onReplyCommitted: () => events.push("reply"),
      onUserCommitted: () => events.push("user"),
      rules,
      shouldStopAfterUser: () => false,
      waitBeforeReply: async () => { events.push("wait"); },
    });

    expect(applied).toEqual(["e2e4", "e7e5"]);
    expect(events).toEqual(["user", "wait", "reply"]);
    expect(result.reply?.uci).toBe("e7e5");
  });

  it("allows a Crazyhouse engine drop reply and stops before a reply at the decision limit", async () => {
    const userMove: VariantLegalMove = {
      from: "e2", kind: "board", promotion: null, san: "e4", to: "e4", uci: "e2e4",
    };
    const dropReply: VariantLegalMove = {
      kind: "drop", role: "knight", san: "N@f7+", to: "f7", uci: "N@f7",
    };
    const first = createRules([dropReply]);
    const dropResult = await runVariantPlayTurn({
      analyze: async () => ({ ...emptyAnalysis, bestMoveUci: "N@f7" }),
      capabilities: { drops: true },
      move: userMove,
      rules: first.rules,
      shouldStopAfterUser: () => false,
    });
    expect(dropResult.reply).toMatchObject({ kind: "drop", uci: "N@f7" });

    const second = createRules([dropReply]);
    const stopped = await runVariantPlayTurn({
      analyze: async () => emptyAnalysis,
      capabilities: { drops: true },
      move: userMove,
      rules: second.rules,
      shouldStopAfterUser: () => true,
    });
    expect(stopped.reply).toBeNull();
    expect(second.applied).toEqual(["e2e4"]);
  });

  it("prefers the historical reply when it remains legal", async () => {
    const userMove: VariantLegalMove = {
      from: "e2", kind: "board", promotion: null, san: "e4", to: "e4", uci: "e2e4",
    };
    const historicalReply: VariantLegalMove = {
      from: "c7", kind: "board", promotion: null, san: "c5", to: "c5", uci: "c7c5",
    };
    const engineReply: VariantLegalMove = {
      from: "e7", kind: "board", promotion: null, san: "e5", to: "e5", uci: "e7e5",
    };
    const { applied, rules } = createRules([historicalReply, engineReply]);
    const result = await runVariantPlayTurn({
      analyze: async () => ({ ...emptyAnalysis, bestMoveUci: "e7e5" }),
      capabilities: { drops: false },
      move: userMove,
      preferredReplyUci: "c7c5",
      rules,
      shouldStopAfterUser: () => false,
    });

    expect(result.reply?.uci).toBe("c7c5");
    expect(applied).toEqual(["e2e4", "c7c5"]);
  });

  it("normalizes the case of a historical Crazyhouse drop reply", async () => {
    const userMove: VariantLegalMove = {
      from: "e2", kind: "board", promotion: null, san: "e4", to: "e4", uci: "e2e4",
    };
    const historicalReply: VariantLegalMove = {
      kind: "drop", role: "knight", san: "N@f7+", to: "f7", uci: "N@f7",
    };
    const engineReply: VariantLegalMove = {
      from: "e7", kind: "board", promotion: null, san: "e5", to: "e5", uci: "e7e5",
    };
    const { rules } = createRules([historicalReply, engineReply]);
    const result = await runVariantPlayTurn({
      analyze: async () => ({ ...emptyAnalysis, bestMoveUci: "e7e5" }),
      capabilities: { drops: true },
      move: userMove,
      preferredReplyUci: "n@f7",
      rules,
      shouldStopAfterUser: () => false,
    });

    expect(result.reply?.uci).toBe("N@f7");
  });

  it("treats a position with no legal moves as terminal even if the runtime flag lags", async () => {
    const userMove: VariantLegalMove = {
      from: "e2", kind: "board", promotion: null, san: "e4", to: "e4", uci: "e2e4",
    };
    const { applied, rules } = createRules([]);
    const result = await runVariantPlayTurn({
      analyze: async () => emptyAnalysis,
      capabilities: { drops: false },
      move: userMove,
      rules,
      shouldStopAfterUser: (terminal) => terminal,
    });

    expect(applied).toEqual(["e2e4"]);
    expect(result.terminalAfterUser).toBe(true);
    expect(result.reply).toBeNull();
  });
});
