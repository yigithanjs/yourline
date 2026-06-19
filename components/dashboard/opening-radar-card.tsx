"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  type TrainingSessionEntry,
} from "@/lib/training-session-storage";
import { computeConfidenceInterval } from "@/lib/confidence";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type AggregatedOpeningStat = {
  slug: string;
  label: string;
  totalAccuracy: number;
  totalCount: number;
  averageAccuracy: number;
  confidenceInterval: number | null;
};

const MIN_SAMPLES_FOR_RELIABLE_RANKING = 8;
const RADAR_MAX_ITEMS_PER_BUCKET = 3;

function aggregateOpeningStats(sessions: TrainingSessionEntry[]): AggregatedOpeningStat[] {
  const map = new Map<string, AggregatedOpeningStat>();

  for (const session of sessions) {
    for (const stat of session.openingStats) {
      const existing = map.get(stat.slug);
      if (existing) {
        existing.totalAccuracy += stat.averageAccuracy * stat.count;
        existing.totalCount += stat.count;
        existing.averageAccuracy = existing.totalAccuracy / existing.totalCount;
        continue;
      }

      map.set(stat.slug, {
        slug: stat.slug,
        label: stat.label,
        totalAccuracy: stat.averageAccuracy * stat.count,
        totalCount: stat.count,
        averageAccuracy: stat.averageAccuracy,
        confidenceInterval: null,
      });
    }
  }

  return [...map.values()]
    .map((entry) => ({
      ...entry,
      confidenceInterval: computeConfidenceInterval(entry.averageAccuracy, entry.totalCount),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function OpeningRadarCard() {
  const { sessions } = useDashboardTrainingData();

  const openingStats = useMemo(() => aggregateOpeningStats(sessions), [sessions]);

  const reliableStats = useMemo(
    () => openingStats.filter((entry) => entry.totalCount >= MIN_SAMPLES_FOR_RELIABLE_RANKING),
    [openingStats],
  );

  const weakest = useMemo(() => {
    return [...reliableStats]
      .sort((a, b) => a.averageAccuracy - b.averageAccuracy)
      .slice(0, RADAR_MAX_ITEMS_PER_BUCKET);
  }, [reliableStats]);

  const strongest = useMemo(() => {
    const blocked = new Set(weakest.map((entry) => entry.slug));
    return [...reliableStats]
      .sort((a, b) => b.averageAccuracy - a.averageAccuracy)
      .filter((entry) => !blocked.has(entry.slug))
      .slice(0, RADAR_MAX_ITEMS_PER_BUCKET);
  }, [reliableStats, weakest]);

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Opening radar</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Weak and strong opening families</h3>

      {openingStats.length === 0 ? (
        <p className="mt-4 text-sm text-white/65">No opening radar data yet. Complete a few sets to build this view.</p>
      ) : reliableStats.length === 0 ? (
        <p className="mt-4 text-sm text-white/65">
          Not enough reliable data yet. Each family needs at least {MIN_SAMPLES_FOR_RELIABLE_RANKING} samples.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg border border-amber-300/20 bg-amber-500/5 p-3">
            <div className="text-xs uppercase tracking-[0.08em] text-amber-100/80 mb-2">Needs work</div>
            {weakest.length === 0 ? (
              <p className="text-xs text-white/60">No weak families identified yet.</p>
            ) : (
              <ul className="space-y-2">
                {weakest.map((entry) => (
                  <li key={`weak-${entry.slug}`} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm text-white/85 truncate">{entry.label}</p>
                      <p className="text-xs text-white/60">{entry.totalCount} samples</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm text-amber-100">{entry.averageAccuracy.toFixed(1)}%</div>
                      {entry.confidenceInterval !== null ? (
                        <div className="text-[11px] text-amber-100/70">+/-{entry.confidenceInterval.toFixed(1)}</div>
                      ) : (
                        <div className="text-[11px] text-amber-100/60">CI unavailable (low sample)</div>
                      )}
                      <Link
                        href={`/train/focus?family=${encodeURIComponent(entry.slug)}`}
                        className="text-xs text-amber-200/80 hover:text-amber-100"
                      >
                        Drill
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-emerald-300/20 bg-emerald-500/5 p-3">
            <div className="text-xs uppercase tracking-[0.08em] text-emerald-100/80 mb-2">Strongest</div>
            {strongest.length === 0 ? (
              <p className="text-xs text-white/60">
                Not enough distinct families yet to rank strengths separately.
              </p>
            ) : (
              <ul className="space-y-2">
                {strongest.map((entry) => (
                  <li key={`strong-${entry.slug}`} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm text-white/85 truncate">{entry.label}</p>
                      <p className="text-xs text-white/60">{entry.totalCount} samples</p>
                    </div>
                    <div className="text-right shrink-0 text-sm text-emerald-100">
                      <div>{entry.averageAccuracy.toFixed(1)}%</div>
                      {entry.confidenceInterval !== null ? (
                        <div className="text-[11px] text-emerald-100/70">+/-{entry.confidenceInterval.toFixed(1)}</div>
                      ) : (
                        <div className="text-[11px] text-emerald-100/60">CI unavailable (low sample)</div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

