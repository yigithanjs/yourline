import { describe, expect, it } from "vitest";
import {
  BLUNDER_WIN_DROP,
  INACCURACY_WIN_DROP,
  MISTAKE_WIN_DROP,
  classifySeverityFromWinDrop,
  moveJudgementTagToSeverity,
  severityToReviewColor,
} from "@/lib/quick-play-feedback";

describe("quick play phase color consistency", () => {
  it("maps reveal win-drop severities to expected colors", () => {
    expect(severityToReviewColor(classifySeverityFromWinDrop(INACCURACY_WIN_DROP))).toBe("yellow");
    expect(severityToReviewColor(classifySeverityFromWinDrop(MISTAKE_WIN_DROP))).toBe("orange");
    expect(severityToReviewColor(classifySeverityFromWinDrop(BLUNDER_WIN_DROP))).toBe("red");
  });

  it("maps phase-1 judgement tags to the same color semantics", () => {
    expect(severityToReviewColor(moveJudgementTagToSeverity("small_drop"))).toBe("yellow");
    expect(severityToReviewColor(moveJudgementTagToSeverity("drift_move"))).toBe("yellow");
    expect(severityToReviewColor(moveJudgementTagToSeverity("clear_mistake"))).toBe("orange");
    expect(severityToReviewColor(moveJudgementTagToSeverity("blunder"))).toBe("red");
  });
});

