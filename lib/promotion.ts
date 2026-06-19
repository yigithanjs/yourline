import { Chess } from "chess.js";

export type PromotionPiece = "q" | "r" | "b" | "n";

export type PromotionSelection = {
  from: string;
  to: string;
  piece: PromotionPiece;
};

export const PROMOTION_PIECES: PromotionPiece[] = ["q", "r", "b", "n"];

export function normalizePromotionPiece(value: string | null | undefined): PromotionPiece | null {
  if (!value) return null;
  const lowered = value.trim().toLowerCase();
  if (lowered === "q" || lowered === "r" || lowered === "b" || lowered === "n") {
    return lowered;
  }
  return null;
}

export type ResolvePromotionDecisionInput = {
  explicitPromotion?: string | null;
  requiresPromotion: boolean;
  autoQueenEnabled: boolean;
  ctrlKey: boolean;
};

export type ResolvePromotionDecisionResult = {
  shouldPrompt: boolean;
  promotion: PromotionPiece | null;
};

export function resolvePromotionDecision({
  explicitPromotion,
  requiresPromotion,
  autoQueenEnabled,
  ctrlKey,
}: ResolvePromotionDecisionInput): ResolvePromotionDecisionResult {
  const normalizedPromotion = normalizePromotionPiece(explicitPromotion);
  if (!requiresPromotion) {
    return { shouldPrompt: false, promotion: normalizedPromotion };
  }
  if (normalizedPromotion) {
    return { shouldPrompt: false, promotion: normalizedPromotion };
  }
  if (autoQueenEnabled || ctrlKey) {
    return { shouldPrompt: false, promotion: "q" };
  }
  return { shouldPrompt: true, promotion: null };
}

function isBackRank(square: string, color: "w" | "b"): boolean {
  const rank = square[1];
  if (!rank) return false;
  return color === "w" ? rank === "8" : rank === "1";
}

export function requiresPromotion(
  chess: Chess,
  from: string,
  to: string,
): boolean {
  let piece: ReturnType<Chess["get"]> | undefined;
  try {
    piece = chess.get(from as Parameters<Chess["get"]>[0]);
  } catch {
    return false;
  }
  if (!piece || piece.type !== "p") return false;
  return isBackRank(to, piece.color);
}
