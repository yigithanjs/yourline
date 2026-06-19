import { describe, expect, it } from "vitest";
import {
  parseReviewDueLimitParam,
  parseReviewDueModeParam,
  parseReviewDueRouteParams,
  resolveReviewDueSessionSource,
} from "@/lib/review-due-route";

describe("review due train client wiring", () => {
  it("parses mode query and supports 10-limit packs", () => {
    expect(parseReviewDueModeParam("fixed")).toBe("fixed");
    expect(parseReviewDueModeParam("active")).toBe("active");
    expect(parseReviewDueModeParam("other")).toBe("active");
    expect(parseReviewDueLimitParam("10")).toBe(10);
    expect(parseReviewDueLimitParam("12")).toBe(10);
    expect(parseReviewDueLimitParam("0")).toBe(1);
    expect(parseReviewDueLimitParam("4.8")).toBe(4);
    expect(parseReviewDueLimitParam("invalid")).toBe(3);
    expect(parseReviewDueLimitParam(null)).toBe(3);
  });

  it("routes active and fixed sessions to distinct set ids", () => {
    expect(resolveReviewDueSessionSource("active")).toEqual({
      mode: "focus",
      setId: "srs-review-active",
      setTitle: "Active weakness repair",
    });
    expect(resolveReviewDueSessionSource("fixed")).toEqual({
      mode: "focus",
      setId: "srs-review-fixed",
      setTitle: "Fixed retention review",
    });
  });

  it("parses the complete route contract from URLSearchParams-like readers", () => {
    const searchParams = new URLSearchParams(
      "mode=fixed&limit=8&source=review_lab",
    );

    expect(parseReviewDueRouteParams(searchParams)).toEqual({
      mode: "fixed",
      limit: 8,
      source: "review_lab",
    });
  });
});
