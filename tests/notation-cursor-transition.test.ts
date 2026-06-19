import {
  clampNotationCursor,
  createMainlineNotationCursorTransitionState,
  isNotationCursorTransitionEqual,
  resolveNotationCursorTransition,
} from "@/lib/notation-cursor-transition";
import { describe, expect, it } from "vitest";

describe("notation cursor transition", () => {
  it("clamps variation cursor to legal bounds", () => {
    expect(clampNotationCursor(-3, 12)).toBe(0);
    expect(clampNotationCursor(99, 12)).toBe(12);
    expect(clampNotationCursor(6, 12)).toBe(6);
  });

  it("resets to canonical mainline state", () => {
    const previous = resolveNotationCursorTransition(
      createMainlineNotationCursorTransitionState(),
      {
        reason: "variation",
        mode: "variation",
        anchorPly: 9,
        lineId: "line-a",
        cursor: 4,
        lineLength: 10,
      },
    );

    const next = resolveNotationCursorTransition(previous, {
      reason: "return_to_mainline",
      mode: "mainline",
      cursor: 8,
      lineLength: 20,
      anchorPly: 3,
      lineId: "line-b",
    });

    expect(next).toEqual({
      mode: "mainline",
      reason: "return_to_mainline",
      cursor: 0,
      anchorPly: null,
      lineId: null,
    });
  });

  it("keeps variation identifiers when omitted in subsequent updates", () => {
    const previous = resolveNotationCursorTransition(
      createMainlineNotationCursorTransitionState(),
      {
        reason: "variation",
        mode: "variation",
        anchorPly: 6,
        lineId: "line-z",
        cursor: 2,
        lineLength: 8,
      },
    );

    const next = resolveNotationCursorTransition(previous, {
      reason: "resume_after_bfcache",
      mode: "variation",
      cursor: 99,
      lineLength: 5,
    });

    expect(next.anchorPly).toBe(6);
    expect(next.lineId).toBe("line-z");
    expect(next.cursor).toBe(5);
  });

  it("compares transition states by all stable fields", () => {
    const first = createMainlineNotationCursorTransitionState();
    const second = createMainlineNotationCursorTransitionState();
    expect(isNotationCursorTransitionEqual(first, second)).toBe(true);

    const updated = resolveNotationCursorTransition(second, {
      reason: "resume_after_bfcache",
      mode: "mainline",
    });
    expect(isNotationCursorTransitionEqual(first, updated)).toBe(false);
  });
});
