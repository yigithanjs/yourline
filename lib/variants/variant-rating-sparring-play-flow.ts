import type { VariantRatingSparringCapabilities } from "@/lib/variants/variant-rating-sparring-config";
import {
  applyVariantLegalMove,
  chooseVariantEngineReply,
} from "@/lib/variants/variant-rating-sparring-session-core";
import type {
  VariantAnalysisResult,
  VariantLegalMove,
  VariantRulesSession,
} from "@/lib/variants/variant-runtime-types";
import { areVariantUciMovesEqual } from "@/lib/variants/variant-move";

export type VariantPlayTurnResult = {
  after: VariantAnalysisResult;
  afterFen: string;
  before: VariantAnalysisResult;
  beforeFen: string;
  reply: VariantLegalMove | null;
  terminalAfterReply: boolean;
  terminalAfterUser: boolean;
  userApplied: boolean;
};

function isTerminalPosition(rules: VariantRulesSession): boolean {
  return rules.isGameOver() || rules.legalMoves().length === 0;
}

export async function runVariantPlayTurn({
  analyze,
  capabilities,
  move,
  preferredReplyUci,
  onReplyCommitted,
  onUserCommitted,
  rules,
  shouldStopAfterUser,
  waitBeforeReply,
}: {
  analyze: (fen: string) => Promise<VariantAnalysisResult>;
  capabilities: Pick<VariantRatingSparringCapabilities, "drops">;
  move: VariantLegalMove;
  preferredReplyUci?: string | null;
  onReplyCommitted?: (reply: VariantLegalMove) => void;
  onUserCommitted?: (move: VariantLegalMove) => void;
  rules: VariantRulesSession;
  shouldStopAfterUser: (terminal: boolean) => boolean;
  waitBeforeReply?: () => Promise<void>;
}): Promise<VariantPlayTurnResult> {
  const beforeFen = rules.fen();
  const beforePromise = analyze(beforeFen);
  if (!applyVariantLegalMove(rules, move)) {
    return {
      after: await beforePromise,
      afterFen: beforeFen,
      before: await beforePromise,
      beforeFen,
      reply: null,
      terminalAfterReply: false,
      terminalAfterUser: false,
      userApplied: false,
    };
  }

  onUserCommitted?.(move);
  const before = await beforePromise;
  const afterFen = rules.fen();
  const after = await analyze(afterFen);
  const terminalAfterUser = isTerminalPosition(rules);
  if (shouldStopAfterUser(terminalAfterUser)) {
    return {
      after,
      afterFen,
      before,
      beforeFen,
      reply: null,
      terminalAfterReply: terminalAfterUser,
      terminalAfterUser,
      userApplied: true,
    };
  }

  const legalReplies = rules.legalMoves();
  const preferredReply = preferredReplyUci
    ? legalReplies.find((candidate) =>
        areVariantUciMovesEqual(candidate.uci, preferredReplyUci),
      ) ?? null
    : null;
  const reply =
    preferredReply ?? chooseVariantEngineReply(legalReplies, after.bestMoveUci, capabilities);
  if (!reply || !applyVariantLegalMove(rules, reply)) {
    return {
      after,
      afterFen,
      before,
      beforeFen,
      reply: null,
      terminalAfterReply: isTerminalPosition(rules),
      terminalAfterUser,
      userApplied: true,
    };
  }

  await waitBeforeReply?.();
  onReplyCommitted?.(reply);
  return {
    after,
    afterFen,
    before,
    beforeFen,
    reply,
    terminalAfterReply: isTerminalPosition(rules),
    terminalAfterUser,
    userApplied: true,
  };
}
