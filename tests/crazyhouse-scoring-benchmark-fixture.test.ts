import { describe, expect, it } from "vitest";

import { CRAZYHOUSE_TREND_SCORING_POLICY } from "@/lib/variants/variant-rating-sparring-config";
import { scoreVariantTrendLine } from "@/lib/variants/variant-trend-scoring";
import { CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS } from "@/tests/fixtures/crazyhouse-scoring-benchmark";

const policy = CRAZYHOUSE_TREND_SCORING_POLICY;

describe("Crazyhouse scoring benchmark fixture", () => {
  it("contains 490 unique, reviewable scenarios across 34 categories", () => {
    expect(CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS).toHaveLength(490);
    expect(new Set(CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS.map((scenario) => scenario.id)).size).toBe(
      490,
    );

    const categoryCounts = new Map<string, number>();
    CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS.forEach((scenario) => {
      categoryCounts.set(scenario.category, (categoryCounts.get(scenario.category) ?? 0) + 1);
      expect(scenario.intent.length).toBeGreaterThan(20);
      expect(scenario.profile.length).toBeGreaterThan(0);
      expect(scenario.tags.length).toBeGreaterThan(0);
      expect(scenario.trainee.decisions.length).toBeGreaterThan(0);
      expect(scenario.trainee.decisions.length).toBeLessThanOrEqual(4);
    });

    expect(categoryCounts.size).toBe(34);
    expect([...categoryCounts.values()].filter((count) => count === 40)).toHaveLength(5);
    expect([...categoryCounts.values()].filter((count) => count === 10)).toHaveLength(29);
  });

  it("covers adverse transitions across trusted-engine evidence levels", () => {
    const matrixCategories = [
      "dominant-to-initiative",
      "initiative-to-unclear",
      "unclear-to-pressure",
      "pressure-to-severe",
      "forced-loss-held",
    ];
    const expectedProfiles = ["unassisted", "exact-1-of-4", "exact-2-of-4", "exact-4-of-4"];

    matrixCategories.forEach((category) => {
      const scenarios = CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS.filter(
        (scenario) => scenario.category === category,
      );
      expect(new Set(scenarios.map((scenario) => scenario.profile))).toEqual(
        new Set(expectedProfiles),
      );
      expectedProfiles.forEach((profile) => {
        expect(scenarios.filter((scenario) => scenario.profile === profile)).toHaveLength(10);
      });
    });
  });

  it("keeps every evaluation valid and every line scorable by the calibration policy", () => {
    CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS.forEach((scenario) => {
      [scenario.trainee, scenario.original].filter(Boolean).forEach((benchmarkLine) => {
        if (!benchmarkLine) return;
        benchmarkLine.decisions.forEach((decision) => {
          [decision.before, decision.after].forEach((evaluation) => {
            expect((evaluation.scoreCp === null) !== (evaluation.mateIn === null)).toBe(true);
          });
        });
        expect(scoreVariantTrendLine(benchmarkLine.decisions, policy, benchmarkLine.options)).not.toBeNull();
      });
    });
  });

  it("does not encode automatic pass/fail expectations before manual review", () => {
    CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS.forEach((scenario) => {
      expect(scenario).not.toHaveProperty("expected");
      expect(scenario).not.toHaveProperty("pass");
      expect(scenario).not.toHaveProperty("status");
    });
  });
});
