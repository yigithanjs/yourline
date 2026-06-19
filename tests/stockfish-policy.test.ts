import { describe, expect, it } from "vitest";
import {
  HARD_MAX_ANALYSIS_MS,
  MATE_EARLY_STOP_MIN_DEPTH,
  resolveSearchTimeoutMs,
  shouldEarlyStopFromMate,
} from "@/lib/stockfish-policy";

describe("stockfish timeout policy", () => {
  it("enforces a hard max timeout", () => {
    expect(resolveSearchTimeoutMs(1_000)).toBeLessThanOrEqual(HARD_MAX_ANALYSIS_MS);
    expect(resolveSearchTimeoutMs(3_000)).toBeLessThanOrEqual(HARD_MAX_ANALYSIS_MS);
    expect(resolveSearchTimeoutMs(8_000)).toBeLessThanOrEqual(HARD_MAX_ANALYSIS_MS);
    expect(resolveSearchTimeoutMs(30_000)).toBe(HARD_MAX_ANALYSIS_MS);
  });

  it("applies mate early-stop threshold", () => {
    expect(shouldEarlyStopFromMate(2, MATE_EARLY_STOP_MIN_DEPTH - 1)).toBe(false);
    expect(shouldEarlyStopFromMate(2, MATE_EARLY_STOP_MIN_DEPTH)).toBe(true);
    expect(shouldEarlyStopFromMate(-3, MATE_EARLY_STOP_MIN_DEPTH)).toBe(true);
    expect(shouldEarlyStopFromMate(null, MATE_EARLY_STOP_MIN_DEPTH + 4)).toBe(false);
  });
});
