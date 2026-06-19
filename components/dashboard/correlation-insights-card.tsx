"use client";

import { useMemo } from "react";
import {
  type TrainingSessionEntry,
  type TrainingSessionMode,
} from "@/lib/training-session-storage";
import { computeConfidenceInterval } from "@/lib/confidence";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type AggregateStat = {
  slug: string;
  label: string;
  count: number;
  averageAccuracy: number;
  confidence: number | null;
};

type AggregateMap = Map<string, { label: string; total: number; count: number }>;

const MIN_RELIABLE_SAMPLE = 8;

function modeLabel(mode: TrainingSessionMode): string {
  if (mode === "quick_play") return "Quick Play";
  if (mode === "set") return "Set";
  if (mode === "guess_the_move") return "Guess The Move";
  return "Focus/Fix";
}

function finalizeAggregate(map: AggregateMap): AggregateStat[] {
  return [...map.entries()]
    .map(([slug, value]) => ({
      slug,
      label: value.label,
      count: value.count,
      averageAccuracy: value.total / value.count,
      confidence: computeConfidenceInterval(value.total / value.count, value.count),
    }))
    .filter((entry) => entry.count >= MIN_RELIABLE_SAMPLE)
    .sort((a, b) => a.averageAccuracy - b.averageAccuracy);
}

function bumpAggregate(map: AggregateMap, slug: string, label: string, count: number, avg: number) {
  if (!Number.isFinite(count) || count <= 0) return;
  if (!Number.isFinite(avg)) return;
  const current = map.get(slug);
  const weighted = avg * count;
  if (current) {
    current.total += weighted;
    current.count += count;
    return;
  }
  map.set(slug, {
    label,
    total: weighted,
    count,
  });
}

function buildModeStats(sessions: TrainingSessionEntry[]): AggregateStat[] {
  const map: AggregateMap = new Map();
  for (const session of sessions) {
    bumpAggregate(
      map,
      session.mode,
      modeLabel(session.mode),
      Math.max(1, session.completedPuzzles),
      session.setAccuracy,
    );
  }
  return finalizeAggregate(map);
}

function buildOpeningStats(sessions: TrainingSessionEntry[]): AggregateStat[] {
  const map: AggregateMap = new Map();
  for (const session of sessions) {
    for (const stat of session.openingStats) {
      bumpAggregate(map, stat.slug, stat.label, stat.count, stat.averageAccuracy);
    }
  }
  return finalizeAggregate(map);
}

function buildEraStats(sessions: TrainingSessionEntry[]): AggregateStat[] {
  const map: AggregateMap = new Map();
  for (const session of sessions) {
    for (const stat of session.eraStats ?? []) {
      bumpAggregate(map, stat.slug, stat.label, stat.count, stat.averageAccuracy);
    }
  }
  return finalizeAggregate(map);
}

function buildDifficultyStats(sessions: TrainingSessionEntry[]): AggregateStat[] {
  const map: AggregateMap = new Map();
  for (const session of sessions) {
    for (const stat of session.difficultyStats ?? []) {
      bumpAggregate(map, stat.slug, stat.label, stat.count, stat.averageAccuracy);
    }
  }
  return finalizeAggregate(map);
}

function insightLine(title: string, weakest: AggregateStat | null, strongest: AggregateStat | null): string | null {
  if (!weakest || !strongest) return null;
  const delta = strongest.averageAccuracy - weakest.averageAccuracy;
  if (!Number.isFinite(delta) || delta < 5) return null;
  return `${title}: ${weakest.label} (${weakest.averageAccuracy.toFixed(1)}%) vs ${strongest.label} (${strongest.averageAccuracy.toFixed(1)}%), gap ${delta.toFixed(1)}%.`;
}

export function CorrelationInsightsCard() {
  const { sessions } = useDashboardTrainingData();

  const modeStats = useMemo(() => buildModeStats(sessions), [sessions]);
  const openingStats = useMemo(() => buildOpeningStats(sessions), [sessions]);
  const eraStats = useMemo(() => buildEraStats(sessions), [sessions]);
  const difficultyStats = useMemo(() => buildDifficultyStats(sessions), [sessions]);

  const insights = useMemo(() => {
    const lines = [
      insightLine(modeStats.length ? "Mode spread" : "", modeStats[0] ?? null, modeStats[modeStats.length - 1] ?? null),
      insightLine(
        openingStats.length ? "Opening spread" : "",
        openingStats[0] ?? null,
        openingStats[openingStats.length - 1] ?? null,
      ),
      insightLine(
        eraStats.length ? "Era spread" : "",
        eraStats[0] ?? null,
        eraStats[eraStats.length - 1] ?? null,
      ),
      insightLine(
        difficultyStats.length ? "Difficulty spread" : "",
        difficultyStats[0] ?? null,
        difficultyStats[difficultyStats.length - 1] ?? null,
      ),
    ].filter((line): line is string => Boolean(line));
    return lines.slice(0, 4);
  }, [difficultyStats, eraStats, modeStats, openingStats]);

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Correlation insights</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Where your accuracy shifts</h3>
      {insights.length === 0 ? (
        <p className="mt-4 text-sm text-white/65">
          Not enough reliable sample yet. Keep training to unlock robust cross-category insights.
        </p>
      ) : (
        <div className="mt-4">
          <p className="text-xs text-white/55">
            Confidence-aware output: insights are shown only for categories with at least{" "}
            {MIN_RELIABLE_SAMPLE} samples.
          </p>
          <ul className="mt-2 space-y-2 text-sm text-white/80">
          {insights.map((line, idx) => (
            <li key={`insight-${idx}`} className="rounded-md border border-white/10 bg-black/20 px-3 py-2">
              {line}
            </li>
          ))}
          </ul>
        </div>
      )}
    </section>
  );
}
