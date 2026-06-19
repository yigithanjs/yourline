import { describe, expect, it } from "vitest";
import {
  buildSummaryEvalDisplay,
  formatEvalScoreCp,
} from "@/lib/quick-play-eval-display";

describe("quick play eval orientation", () => {
  it("keeps summary eval signs in white POV regardless of player color", () => {
    const whiteSide = buildSummaryEvalDisplay({
      startEvalCp: -100,
      endEvalCp: 200,
      summaryTerminalPosition: false,
      playerColor: "white",
    });
    const blackSide = buildSummaryEvalDisplay({
      startEvalCp: -100,
      endEvalCp: 200,
      summaryTerminalPosition: false,
      playerColor: "black",
    });

    expect(whiteSide.startLabel).toBe("-1.0");
    expect(whiteSide.endLabel).toBe("+2.0");
    expect(blackSide.startLabel).toBe("-1.0");
    expect(blackSide.endLabel).toBe("+2.0");
  });

  it("never renders negative signed zero", () => {
    expect(formatEvalScoreCp(0)).toBe("0.0");
    expect(formatEvalScoreCp(-0)).toBe("0.0");
    expect(formatEvalScoreCp(-0.01)).toBe("0.0");
  });
});
