import { describe, expect, it } from "vitest";
import { resolvePromotionDecision } from "@/lib/promotion";

describe("resolvePromotionDecision", () => {
  it("keeps explicit promotion when provided", () => {
    const result = resolvePromotionDecision({
      explicitPromotion: "n",
      requiresPromotion: true,
      autoQueenEnabled: true,
      ctrlKey: true,
    });
    expect(result).toEqual({
      shouldPrompt: false,
      promotion: "n",
    });
  });

  it("auto promotes to queen when setting is enabled", () => {
    const result = resolvePromotionDecision({
      explicitPromotion: null,
      requiresPromotion: true,
      autoQueenEnabled: true,
      ctrlKey: false,
    });
    expect(result).toEqual({
      shouldPrompt: false,
      promotion: "q",
    });
  });

  it("auto promotes to queen when ctrl is held", () => {
    const result = resolvePromotionDecision({
      explicitPromotion: null,
      requiresPromotion: true,
      autoQueenEnabled: false,
      ctrlKey: true,
    });
    expect(result).toEqual({
      shouldPrompt: false,
      promotion: "q",
    });
  });

  it("prompts when promotion is required and no auto conditions are enabled", () => {
    const result = resolvePromotionDecision({
      explicitPromotion: null,
      requiresPromotion: true,
      autoQueenEnabled: false,
      ctrlKey: false,
    });
    expect(result).toEqual({
      shouldPrompt: true,
      promotion: null,
    });
  });

  it("does not prompt on non-promotion moves", () => {
    const result = resolvePromotionDecision({
      explicitPromotion: null,
      requiresPromotion: false,
      autoQueenEnabled: false,
      ctrlKey: false,
    });
    expect(result).toEqual({
      shouldPrompt: false,
      promotion: null,
    });
  });
});
