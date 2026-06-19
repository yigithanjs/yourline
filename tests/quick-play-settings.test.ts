import { describe, expect, it } from "vitest";
import { defaultQuickPlaySettings, sanitizeQuickPlaySettings } from "@/lib/quick-play-settings";

describe("quick-play settings defaults", () => {
  it("keeps Mastery Path opponent engine defaults in the Quick Play contract", () => {
    expect(defaultQuickPlaySettings.analysisDepth).toBe(10);
    expect(defaultQuickPlaySettings.analysisMoveTimeMs).toBe(300);
    expect(defaultQuickPlaySettings.showBestMoveArrow).toBe(true);
    expect(defaultQuickPlaySettings.autoQueenPromotion).toBe(false);
    expect(defaultQuickPlaySettings.requiredUserMovesDefault).toBe(4);
  });

  it("sanitizes invalid values back into safe bounds", () => {
    const sanitized = sanitizeQuickPlaySettings({
      requiredUserMovesDefault: 999,
      analysisDepth: 999,
      analysisMoveTimeMs: 10,
      autoQueenPromotion: "yes" as unknown as boolean,
      showBestMoveArrow: 1 as unknown as boolean,
    });
    expect(sanitized.requiredUserMovesDefault).toBe(8);
    expect(sanitized.analysisDepth).toBe(30);
    expect(sanitized.analysisMoveTimeMs).toBe(250);
    expect(sanitized.autoQueenPromotion).toBe(true);
    expect(sanitized.showBestMoveArrow).toBe(true);
  });

  it("keeps legacy-compatible values stable within the current schema", () => {
    const sanitized = sanitizeQuickPlaySettings({
      requiredUserMovesDefault: 6,
      allowEarlyStop: false,
      autoPlayMasterLine: true,
      analysisDepth: 20,
      analysisMoveTimeMs: 1200,
      showBestMoveArrow: false,
      boardFlipped: true,
    });
    expect(sanitized.requiredUserMovesDefault).toBe(6);
    expect(sanitized.allowEarlyStop).toBe(false);
    expect(sanitized.autoPlayMasterLine).toBe(true);
    expect(sanitized.analysisDepth).toBe(20);
    expect(sanitized.analysisMoveTimeMs).toBe(1200);
    expect(sanitized.showBestMoveArrow).toBe(false);
    expect(sanitized.boardFlipped).toBe(true);
    expect(sanitized.autoQueenPromotion).toBe(false);
  });
});
