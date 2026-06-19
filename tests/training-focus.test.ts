import { describe, expect, it } from "vitest";
import { computeWeightedSampleStats } from "@/lib/training-focus";

describe("computeWeightedSampleStats", () => {
  it("handles unequal weights with unbiased weighted variance", () => {
    const stats = computeWeightedSampleStats([
      { value: 40, weight: 1 },
      { value: 80, weight: 3 },
      { value: 60, weight: 2 },
    ]);
    expect(stats.mean).toBeCloseTo(66.667, 2);
    expect(stats.stdDev).toBeGreaterThan(0);
    expect(stats.effectiveSample).toBeGreaterThan(1);
  });

  it("guards low/invalid denominator without NaN", () => {
    const stats = computeWeightedSampleStats([{ value: 70, weight: 1 }]);
    expect(stats.mean).toBe(70);
    expect(stats.stdDev).toBe(0);
    expect(Number.isNaN(stats.stdDev)).toBe(false);
  });
});
