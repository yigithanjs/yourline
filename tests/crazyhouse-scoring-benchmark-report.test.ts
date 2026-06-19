import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CRAZYHOUSE_TREND_SCORING_POLICY } from "@/lib/variants/variant-rating-sparring-config";
import {
  compareVariantTrendLines,
  scoreVariantTrendLine,
  type VariantTrendLineScore,
} from "@/lib/variants/variant-trend-scoring";
import {
  CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS,
  type CrazyhouseBenchmarkScenario,
} from "@/tests/fixtures/crazyhouse-scoring-benchmark";

type BenchmarkResult = {
  category: string;
  comparison: "original" | "tie" | "trainee" | "";
  id: string;
  intent: string;
  original: VariantTrendLineScore | null;
  profile: string;
  tags: string;
  trainee: VariantTrendLineScore;
};

type CategorySummary = {
  averageBonus: number;
  averageHandling: number;
  averageScore: number;
  category: string;
  maximumScore: number;
  minimumScore: number;
  scenarioCount: number;
};

type ProfileSummary = {
  averageScore: number;
  category: string;
  maximumScore: number;
  minimumScore: number;
  profile: string;
  scenarioCount: number;
};

const policy = CRAZYHOUSE_TREND_SCORING_POLICY;

function scoreScenario(scenario: CrazyhouseBenchmarkScenario): BenchmarkResult {
  const trainee = scoreVariantTrendLine(
    scenario.trainee.decisions,
    policy,
    scenario.trainee.options,
  );
  if (!trainee) throw new Error(`Scenario ${scenario.id} did not produce a trainee score.`);
  const original = scenario.original
    ? scoreVariantTrendLine(scenario.original.decisions, policy, scenario.original.options)
    : null;
  const comparison = original
    ? trainee.score === original.score
      ? "tie"
      : compareVariantTrendLines({ original, policy, user: trainee }).outplayedOriginal
        ? "trainee"
        : "original"
    : "";
  return {
    category: scenario.category,
    comparison,
    id: scenario.id,
    intent: scenario.intent,
    original,
    profile: scenario.profile,
    tags: scenario.tags.join("|"),
    trainee,
  };
}

function average(values: number[]): number {
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function summarizeCategories(results: BenchmarkResult[]): CategorySummary[] {
  const categories = new Map<string, BenchmarkResult[]>();
  results.forEach((result) => {
    categories.set(result.category, [...(categories.get(result.category) ?? []), result]);
  });
  return [...categories.entries()]
    .map(([category, categoryResults]) => {
      const scores = categoryResults.map((result) => result.trainee.score);
      return {
        averageBonus: average(categoryResults.map((result) => result.trainee.qualityBonus)),
        averageHandling: average(categoryResults.map((result) => result.trainee.handlingScore)),
        averageScore: average(scores),
        category,
        maximumScore: Math.max(...scores),
        minimumScore: Math.min(...scores),
        scenarioCount: categoryResults.length,
      };
    })
    .sort((first, second) => second.averageScore - first.averageScore);
}

function summarizeProfiles(results: BenchmarkResult[]): ProfileSummary[] {
  const profiles = new Map<string, BenchmarkResult[]>();
  results.forEach((result) => {
    const key = `${result.category}:${result.profile}`;
    profiles.set(key, [...(profiles.get(key) ?? []), result]);
  });
  return [...profiles.values()]
    .map((profileResults) => {
      const first = profileResults[0];
      if (!first) throw new Error("Benchmark profile summary cannot be empty.");
      const scores = profileResults.map((result) => result.trainee.score);
      return {
        averageScore: average(scores),
        category: first.category,
        maximumScore: Math.max(...scores),
        minimumScore: Math.min(...scores),
        profile: first.profile,
        scenarioCount: profileResults.length,
      };
    })
    .sort(
      (first, second) =>
        first.category.localeCompare(second.category) ||
        first.profile.localeCompare(second.profile),
    );
}

function markdownTable(headers: string[], rows: Array<Array<number | string>>): string {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

function csvCell(value: number | string): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function formatEvaluation(evaluation: {
  mateIn: number | null;
  scoreCp: number | null;
}): string {
  if (evaluation.mateIn !== null) {
    return evaluation.mateIn > 0 ? `M${evaluation.mateIn}` : `-M${Math.abs(evaluation.mateIn)}`;
  }
  if (evaluation.scoreCp === null) return "--";
  const pawns = evaluation.scoreCp / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(1)}`;
}

function formatState(state: string): string {
  return state.replaceAll("_", " ");
}

function evalPath(score: VariantTrendLineScore): string {
  if (score.decisionScores.length === 0) return "--";
  return score.decisionScores
    .map(
      (decision) =>
        `${formatEvaluation(decision.before)} -> ${formatEvaluation(decision.after)}`,
    )
    .join(" | ");
}

function buildDetailsCsv(results: BenchmarkResult[]): string {
  const headers = [
    "id",
    "category",
    "profile",
    "tags",
    "handling",
    "quality_bonus",
    "total",
    "line_outcome_penalty",
    "eval_path",
    "held",
    "improved",
    "declines",
    "collapses",
    "missed_forced_wins",
    "matched_fsf",
    "original_handling",
    "original_quality_bonus",
    "original_total",
    "comparison",
    "intent",
  ];
  const rows = results.map((result) => [
    result.id,
    result.category,
    result.profile,
    result.tags,
    result.trainee.handlingScore,
    result.trainee.qualityBonus,
    result.trainee.score,
    result.trainee.lineOutcomePenalty,
    evalPath(result.trainee),
    result.trainee.maintainedTransitions,
    result.trainee.favorableTransitions,
    result.trainee.unfavorableTransitions,
    result.trainee.collapseCount,
    result.trainee.missedOpportunityCount,
    result.trainee.exactBestMoveCount,
    result.original?.handlingScore ?? "",
    result.original?.qualityBonus ?? "",
    result.original?.score ?? "",
    result.comparison,
    result.intent,
  ]);
  return `${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
}

function buildLineDetailsMarkdown(label: string, score: VariantTrendLineScore): string {
  const handlingPoints = score.decisionScores.map((decision) => decision.handlingPoints);
  const qualityPoints = score.decisionScores.map((decision) => decision.qualityPoints);
  const resiliencePenalty = score.decisionScores.reduce(
    (total, decision) => total + decision.resiliencePenalty,
    0,
  );
  const rows = score.decisionScores.map((decision, index) => [
    index + 1,
    formatEvaluation(decision.before),
    formatState(decision.beforeState),
    formatEvaluation(decision.after),
    formatState(decision.afterState),
    decision.matchedBestMove ? "yes" : "no",
    `${decision.handlingPoints}/20`,
    `-${decision.resiliencePenalty}`,
    `${decision.qualityPoints}/5`,
  ]);
  return `### ${label}: ${score.score}/100

- Eval path: \`${evalPath(score)}\`
- Position handling: **${score.handlingScore}/80**
- Quality bonus: **${score.qualityBonus}/20**
- Handling calculation: average of \`${handlingPoints.join(", ")}\` x 4 - ${resiliencePenalty} resilience penalty - ${score.lineOutcomePenalty} line outcome penalty = **${score.handlingScore}**
- Bonus calculation: average of \`${qualityPoints.join(", ")}\` x 4 = **${score.qualityBonus}**

${markdownTable(
  [
    "Move",
    "Before eval",
    "Before state",
    "After eval",
    "After state",
    "Exact FSF",
    "Handling",
    "Penalty",
    "Bonus",
  ],
  rows,
)}
`;
}

function buildScenarioDetailsMarkdown(results: BenchmarkResult[]): string {
  return `# Crazyhouse Scoring Scenario Details

This file shows exactly which evaluations produced each score.

## How To Read A Scenario

- Each row is one trainee decision. Opponent replies are already reflected in the next row's **Before eval**.
- The eval path shows before -> after pairs; each vertical separator skips over the opponent reply.
- Handling points are averaged and scaled to **80**, then resilience penalties are subtracted.
- Bonus points are averaged and scaled to **20**.
- The final score is position handling plus quality bonus.
- A high numeric eval drop can still receive full handling points when both evaluations remain in the same practical state.

${results
  .map(
    (result) => `## ${result.id}

**Category:** ${result.category}  
**Profile:** ${result.profile}  
**What this tests:** ${result.intent}

${buildLineDetailsMarkdown("Trainee line", result.trainee)}
${result.original ? buildLineDetailsMarkdown("Original line", result.original) : ""}
${result.original ? `**Comparison:** ${result.comparison}\n` : ""}
`,
  )
  .join("\n")}
`;
}

function buildSummaryMarkdown(
  results: BenchmarkResult[],
  summaries: CategorySummary[],
  profileSummaries: ProfileSummary[],
): string {
  const suspiciousLow = summaries.filter((summary) => summary.averageScore < 35);
  const suspiciousHigh = summaries.filter((summary) => summary.averageScore > 97);
  const comparisonResults = results.filter((result) => result.original);
  const qualityMatrixCategories = new Set(
    profileSummaries
      .filter((summary) => summary.profile !== "unassisted")
      .map((summary) => summary.category),
  );
  const generatedAt = new Date().toISOString();
  return `# Crazyhouse Scoring Benchmark Report

Generated: ${generatedAt}

This report is diagnostic. It does not declare pass/fail judgments.

For the actual evaluation sequences and move-by-move score calculation, open
\`scenarios.md\`. The category table below is only a quick overview.

## Overview

- Scenarios: ${results.length}
- Categories: ${summaries.length}
- Head-to-head scenarios: ${comparisonResults.length}
- Lowest category average: ${summaries.at(-1)?.averageScore ?? "--"}
- Highest category average: ${summaries[0]?.averageScore ?? "--"}

## Category Summary

${markdownTable(
  ["Category", "Count", "Min", "Average", "Max", "Handling avg", "Bonus avg"],
  summaries.map((summary) => [
    summary.category,
    summary.scenarioCount,
    summary.minimumScore,
    summary.averageScore,
    summary.maximumScore,
    summary.averageHandling,
    summary.averageBonus,
  ]),
)}

## Quality Matrix

These categories deliberately reuse similar practical transitions with different
amounts of trusted Fairy Stockfish evidence.

${markdownTable(
  ["Category", "Profile", "Count", "Min", "Average", "Max"],
  profileSummaries
    .filter((summary) => qualityMatrixCategories.has(summary.category))
    .map((summary) => [
      summary.category,
      summary.profile,
      summary.scenarioCount,
      summary.minimumScore,
      summary.averageScore,
      summary.maximumScore,
    ]),
)}

## Extreme Categories To Review

Very high averages:

${suspiciousHigh.length > 0 ? suspiciousHigh.map((summary) => `- ${summary.category}: ${summary.averageScore}`).join("\n") : "- None"}

Very low averages:

${suspiciousLow.length > 0 ? suspiciousLow.map((summary) => `- ${summary.category}: ${summary.averageScore}`).join("\n") : "- None"}

## Head-To-Head Results

${markdownTable(
  ["Scenario", "Trainee", "Original", "Difference", "Result"],
  comparisonResults.map((result) => [
    result.id,
    result.trainee.score,
    result.original?.score ?? "--",
    result.original ? result.trainee.score - result.original.score : "--",
    result.comparison,
  ]),
)}
`;
}

describe("Crazyhouse scoring benchmark report", () => {
  it("scores all scenarios and writes manual-review reports", async () => {
    const results = CRAZYHOUSE_SCORING_BENCHMARK_SCENARIOS.map(scoreScenario);
    const summaries = summarizeCategories(results);
    const profileSummaries = summarizeProfiles(results);
    const artifactDirectory = path.join(process.cwd(), ".codex-artifacts", "crazyhouse-scoring");
    await mkdir(artifactDirectory, { recursive: true });
    await Promise.all([
      writeFile(
        path.join(artifactDirectory, "summary.md"),
        buildSummaryMarkdown(results, summaries, profileSummaries),
        "utf8",
      ),
      writeFile(path.join(artifactDirectory, "details.csv"), buildDetailsCsv(results), "utf8"),
      writeFile(
        path.join(artifactDirectory, "scenarios.md"),
        buildScenarioDetailsMarkdown(results),
        "utf8",
      ),
    ]);

    expect(results).toHaveLength(490);
    expect(summaries).toHaveLength(34);
    expect(results.every((result) => result.trainee.score >= 0 && result.trainee.score <= 100)).toBe(
      true,
    );
  });
});
