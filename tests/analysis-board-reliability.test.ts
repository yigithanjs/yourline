import { describe, expect, it } from "vitest";
import {
  ANALYSIS_TRANSITION_FALLBACK_MS,
  COMPUTER_REVIEW_DESKTOP_TARGET_DEPTH,
  COMPUTER_REVIEW_DESKTOP_TIMEOUT_MS,
  COMPUTER_REVIEW_MOBILE_TARGET_DEPTH,
  COMPUTER_REVIEW_MOBILE_TIMEOUT_MS,
} from "@/lib/analysis-board-contract";
import {
  resolveAnalysisDisplayDepth,
  resolveAnalysisDisplayScore,
  resolveTransientAnalysisFallback,
} from "@/lib/analysis-display";

describe("analysis board reliability contracts", () => {
  it("keeps explicit desktop and mobile computer-review targets", () => {
    expect(COMPUTER_REVIEW_DESKTOP_TARGET_DEPTH).toBe(22);
    expect(COMPUTER_REVIEW_MOBILE_TARGET_DEPTH).toBe(20);
    expect(COMPUTER_REVIEW_DESKTOP_TIMEOUT_MS).toBe(15_000);
    expect(COMPUTER_REVIEW_MOBILE_TIMEOUT_MS).toBe(9_000);
  });

  it("allows transient stale fallback reuse only inside the fallback window", () => {
    const previousFallback = { fen: "prev-fen", score: 33, depth: 19, mateIn: null };

    expect(
      resolveTransientAnalysisFallback({
        fallback: previousFallback,
        currentFen: "next-fen",
        previousFen: "prev-fen",
        nowMs: 500,
        expiresAtMs: 500 + ANALYSIS_TRANSITION_FALLBACK_MS,
      }),
    ).toEqual(previousFallback);

    expect(
      resolveTransientAnalysisFallback({
        fallback: previousFallback,
        currentFen: "next-fen",
        previousFen: "prev-fen",
        nowMs: 500 + ANALYSIS_TRANSITION_FALLBACK_MS + 1,
        expiresAtMs: 500 + ANALYSIS_TRANSITION_FALLBACK_MS,
      }),
    ).toBeNull();
  });

  it("never reuses fallback from unrelated positions", () => {
    expect(
      resolveTransientAnalysisFallback({
        fallback: { fen: "other-fen", score: 18, depth: 14, mateIn: null },
        currentFen: "current-fen",
        previousFen: "previous-fen",
        nowMs: 100,
        expiresAtMs: 100 + ANALYSIS_TRANSITION_FALLBACK_MS,
      }),
    ).toBeNull();
  });

  it("prefers live frame values and only falls back when live data is missing", () => {
    expect(
      resolveAnalysisDisplayScore({
        frame: { fen: "a", scoreCp: 48 },
        fallback: { fen: "a", score: 21 },
      }),
    ).toBe(48);

    expect(
      resolveAnalysisDisplayScore({
        frame: { fen: "a", scoreCp: null },
        fallback: { fen: "a", score: 21 },
      }),
    ).toBe(21);

    expect(
      resolveAnalysisDisplayDepth({
        frame: { fen: "a", depth: null },
        fallback: { fen: "a", depth: 17 },
      }),
    ).toBe(17);
  });
});
