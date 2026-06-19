"use client";

import { useMemo } from "react";
import {
  type PositionFingerprintSessionStat,
  type TrainingSessionEntry,
} from "@/lib/training-session-storage";
import { computeConfidenceInterval } from "@/lib/confidence";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type AggregateStat = {
  slug: string;
  label: string;
  count: number;
  averageAccuracy: number;
  confidenceInterval: number | null;
};

const MIN_SAMPLE = 6;

function aggregateFingerprintStats(sessions: TrainingSessionEntry[]): AggregateStat[] {
  const map = new Map<string, AggregateStat>();

  sessions.forEach((session) => {
    (session.fingerprintStats ?? []).forEach((stat: PositionFingerprintSessionStat) => {
      const existing = map.get(stat.slug);
      if (existing) {
        const weightedTotal =
          existing.averageAccuracy * existing.count + stat.averageAccuracy * stat.count;
        existing.count += stat.count;
        existing.averageAccuracy = weightedTotal / existing.count;
        existing.confidenceInterval = computeConfidenceInterval(existing.averageAccuracy, existing.count);
        return;
      }
      map.set(stat.slug, {
        slug: stat.slug,
        label: stat.label,
        count: stat.count,
        averageAccuracy: stat.averageAccuracy,
        confidenceInterval: computeConfidenceInterval(stat.averageAccuracy, stat.count),
      });
    });
  });

  return [...map.values()]
    .filter((entry) => entry.count >= MIN_SAMPLE)
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function FingerprintRadarCard() {
  const { sessions } = useDashboardTrainingData();

  const stats = useMemo(() => aggregateFingerprintStats(sessions), [sessions]);
  const weakest = useMemo(() => [...stats].sort((a, b) => a.averageAccuracy - b.averageAccuracy)[0], [stats]);
  const strongest = useMemo(() => {
    const blocked = weakest?.slug;
    return [...stats]
      .sort((a, b) => b.averageAccuracy - a.averageAccuracy)
      .find((entry) => entry.slug !== blocked);
  }, [stats, weakest]);

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Position fingerprints</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Structure strengths and gaps</h3>

      {stats.length === 0 ? (
        <p className="mt-4 text-sm text-white/65">
          Not enough fingerprint data yet. Complete more sets to unlock structure-level trends.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg border border-amber-300/20 bg-amber-500/5 p-3">
            <div className="text-[11px] uppercase tracking-[0.08em] text-amber-100/75">Needs work</div>
            {weakest ? (
              <>
                <p className="mt-1 text-sm text-white/90">{weakest.label}</p>
                <p className="text-xs text-white/60">{weakest.count} samples</p>
                <p className="mt-1 text-amber-100">{weakest.averageAccuracy.toFixed(1)}%</p>
                {weakest.confidenceInterval !== null ? (
                  <p className="text-[11px] text-amber-100/70">+/-{weakest.confidenceInterval.toFixed(1)}</p>
                ) : (
                  <p className="text-[11px] text-amber-100/60">CI unavailable (low sample)</p>
                )}
              </>
            ) : (
              <p className="mt-2 text-xs text-white/60">No weak structure identified.</p>
            )}
          </div>
          <div className="rounded-lg border border-emerald-300/20 bg-emerald-500/5 p-3">
            <div className="text-[11px] uppercase tracking-[0.08em] text-emerald-100/75">Strongest</div>
            {strongest ? (
              <>
                <p className="mt-1 text-sm text-white/90">{strongest.label}</p>
                <p className="text-xs text-white/60">{strongest.count} samples</p>
                <p className="mt-1 text-emerald-100">{strongest.averageAccuracy.toFixed(1)}%</p>
                {strongest.confidenceInterval !== null ? (
                  <p className="text-[11px] text-emerald-100/70">+/-{strongest.confidenceInterval.toFixed(1)}</p>
                ) : (
                  <p className="text-[11px] text-emerald-100/60">CI unavailable (low sample)</p>
                )}
              </>
            ) : (
              <p className="mt-2 text-xs text-white/60">
                More distinct fingerprint samples needed.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
