import { describe, expect, it } from "vitest";
import {
  formatMasterReferenceStatusLine,
  formatSummaryAccuracyLabel,
  formatSummaryMasterAccuracyLabel,
  resolveSummaryMasterReferenceDisplay,
} from "@/lib/quick-play-summary-display";
import {
  FIXED_REVIEW_SET_ID,
  LEGACY_REVIEW_SET_ID,
  resolveReviewQueueMode,
  resolveReviewRestartHref,
} from "@/lib/quick-play-review";

describe("quick play cleanup and summary display contracts", () => {
  it("uses review outcome queue modes and restart links consistently", () => {
    expect(resolveReviewQueueMode(FIXED_REVIEW_SET_ID)).toBe("fixed");
    expect(resolveReviewQueueMode(LEGACY_REVIEW_SET_ID)).toBe("active");
    expect(resolveReviewQueueMode("some-other-set")).toBeNull();

    expect(resolveReviewRestartHref(FIXED_REVIEW_SET_ID)).toBe(
      "/train/review-due?mode=fixed&limit=3&source=review_lab",
    );
    expect(resolveReviewRestartHref("anything-else")).toBe(
      "/train/review-due?mode=active&limit=3&source=review_lab",
    );
  });

  it("keeps canonical game-reference status messaging explicit", () => {
    expect(
      formatMasterReferenceStatusLine({
        status: "calculating",
        unavailableReason: null,
        locale: "en",
      }),
    ).toBe("Game reference: calculating");

    expect(
      formatMasterReferenceStatusLine({
        status: "refining",
        unavailableReason: null,
        locale: "en",
      }),
    ).toBe("Game reference: refining");

    expect(
      formatMasterReferenceStatusLine({
        status: "unavailable",
        unavailableReason: "Original game line data is missing for this puzzle.",
        locale: "en",
      }),
    ).toBe("Game reference: unavailable - Original game line data is missing for this puzzle.");
  });

  it("keeps summary accuracy numeric except for the 59 wording fallback", () => {
    expect(formatSummaryAccuracyLabel(72.36, "en")).toBe("72.4%");
    expect(formatSummaryAccuracyLabel(59, "en")).toBe("Low");
    expect(formatSummaryAccuracyLabel(59, "fr")).toBe("Faible");
    expect(formatSummaryAccuracyLabel(59, "tr")).toBe("Dusuk");

    expect(
      formatSummaryMasterAccuracyLabel({
        accuracy: 88.01,
        status: "ready",
        locale: "en",
      }),
    ).toBe("88.0%");
  });

  it("hides provisional master accuracy while canonical replay is pending", () => {
    expect(
      resolveSummaryMasterReferenceDisplay({
        activeSnapshot: null,
        canonicalPending: true,
        directAccuracy: 73.4,
        directComparableMoveCount: 4,
        estimateAccuracy: null,
        status: "calculating",
      }),
    ).toEqual({
      accuracy: null,
      comparableMoveCount: 0,
      effectiveStatus: "calculating",
      displayStatus: "refining",
    });
  });

  it("shows canonical snapshot master accuracy once it is ready", () => {
    expect(
      resolveSummaryMasterReferenceDisplay({
        activeSnapshot: {
          accuracy: 81.2,
          comparableMoveCount: 4,
          status: "ready",
        },
        canonicalPending: false,
        directAccuracy: 73.4,
        directComparableMoveCount: 4,
        estimateAccuracy: null,
        status: "calculating",
      }),
    ).toEqual({
      accuracy: 81.2,
      comparableMoveCount: 4,
      effectiveStatus: "ready",
      displayStatus: "ready",
    });
  });
});
