import { describe, expect, it } from "vitest";
import {
  INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH,
  INTERACTIVE_ANALYSIS_MOBILE_MIN_DEPTH,
  INTERACTIVE_ANALYSIS_MAX_DEPTH,
  hasUsableInteractiveAnalysisPayload,
  resolveInteractiveAnalysisBaselineDepth,
  resolveInteractiveAnalysisTargetDepth,
} from "@/lib/analysis-board-contract";

describe("analysis board interactive depth policy", () => {
  it("keeps desktop live analysis at the existing minimum depth", () => {
    expect(
      resolveInteractiveAnalysisBaselineDepth({
        preferredDepth: 14,
        isMobileProfile: false,
      }),
    ).toBe(INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH);
  });

  it("uses a shallower automatic mobile target for first eval responsiveness", () => {
    expect(
      resolveInteractiveAnalysisTargetDepth({
        preferredDepth: 14,
        requestedDepth: INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH,
        isMobileProfile: true,
      }),
    ).toBe(INTERACTIVE_ANALYSIS_MOBILE_MIN_DEPTH);
  });

  it("preserves explicit deeper analysis requests and clamps to the hard max", () => {
    expect(
      resolveInteractiveAnalysisTargetDepth({
        preferredDepth: 14,
        requestedDepth: INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH,
        overrideDepth: 22,
        isMobileProfile: true,
      }),
    ).toBe(22);
    expect(
      resolveInteractiveAnalysisTargetDepth({
        preferredDepth: 14,
        requestedDepth: 99,
        isMobileProfile: false,
      }),
    ).toBe(INTERACTIVE_ANALYSIS_MAX_DEPTH);
  });

  it("only treats score-bearing live analysis as usable", () => {
    expect(
      hasUsableInteractiveAnalysisPayload({
        scoreCp: null,
        mateIn: null,
        multiPv: [],
      }),
    ).toBe(false);
    expect(
      hasUsableInteractiveAnalysisPayload({
        scoreCp: null,
        mateIn: null,
        multiPv: [
          {
            multipv: 1,
            scoreCp: null,
            mateIn: null,
            bestMoveUci: "e2e4",
            pvUci: ["e2e4"],
          },
        ],
      }),
    ).toBe(false);
    expect(
      hasUsableInteractiveAnalysisPayload({
        scoreCp: null,
        mateIn: null,
        multiPv: [
          {
            multipv: 1,
            scoreCp: 12,
            mateIn: null,
            bestMoveUci: "e2e4",
            pvUci: ["e2e4"],
          },
        ],
      }),
    ).toBe(true);
  });
});
