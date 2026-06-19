"use client";

import { useMemo } from "react";
import {
  type SessionTimingStats,
  type TrainingSessionEntry,
} from "@/lib/training-session-storage";
import { formatThinkTime } from "@/lib/training-timing";
import { buildTimelinePoints } from "@/components/dashboard/accuracy-timeline-card";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type AggregateTiming = {
  sampleCount: number;
  averageThinkTimeMs: number;
  fastMoveRate: number;
  fastMistakeRate: number;
};

function aggregateTiming(sessions: TrainingSessionEntry[]): AggregateTiming | null {
  let sampleCount = 0;
  let weightedThinkTime = 0;
  let weightedFast = 0;
  let weightedFastMistake = 0;

  sessions.forEach((session) => {
    const timing = session.timingStats as SessionTimingStats | null | undefined;
    if (!timing || timing.sampleCount <= 0) return;
    sampleCount += timing.sampleCount;
    weightedThinkTime += timing.averageThinkTimeMs * timing.sampleCount;
    weightedFast += timing.fastMoveRate * timing.sampleCount;
    weightedFastMistake += timing.fastMistakeRate * timing.sampleCount;
  });

  if (sampleCount <= 0) return null;
  return {
    sampleCount,
    averageThinkTimeMs: Math.round(weightedThinkTime / sampleCount),
    fastMoveRate: weightedFast / sampleCount,
    fastMistakeRate: weightedFastMistake / sampleCount,
  };
}

export function PerformanceMetricsCard() {
  const { sessions } = useDashboardTrainingData();
  const points = useMemo(() => buildTimelinePoints(sessions), [sessions]);
  const timing = useMemo(() => aggregateTiming(sessions), [sessions]);

  const path = useMemo(() => {
    if (!points.length) return "";
    return points
      .map((point, idx) => {
        const x = 10 + point.x * 140;
        const y = 10 + point.y * 74;
        return `${idx === 0 ? "M" : "L"} ${x} ${y}`;
      })
      .join(" ");
  }, [points]);

  const latest = points[points.length - 1];
  const previous = points.length >= 2 ? points[points.length - 2] : null;
  const delta = latest && previous ? latest.accuracy - previous.accuracy : 0;
  const hasData = points.length > 0 || timing !== null;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Performance trends</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Accuracy + think-time</h3>

      {!hasData ? (
        <p className="mt-4 text-sm text-white/65">
          No performance data yet. Complete a set to unlock trend metrics.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-[1.1fr_1fr]">
          <div className="rounded-lg border border-white/10 bg-black/20 p-3">
            {points.length === 0 ? (
              <p className="text-sm text-white/65">Need at least one completed session for timeline.</p>
            ) : (
              <>
                <svg
                  viewBox="0 0 160 96"
                  className="w-full h-[118px]"
                  role="img"
                  aria-label="Performance sparkline"
                >
                  <rect x="10" y="10" width="140" height="74" rx="8" fill="rgba(255,255,255,0.02)" />
                  {[60, 70, 80].map((band) => {
                    const y = 10 + (1 - band / 100) * 74;
                    return (
                      <line
                        key={`band-${band}`}
                        x1="10"
                        x2="150"
                        y1={y}
                        y2={y}
                        stroke="rgba(255,255,255,0.12)"
                        strokeDasharray="3 4"
                      />
                    );
                  })}
                  <path d={path} fill="none" stroke="rgba(16,185,129,0.95)" strokeWidth="2.5" />
                </svg>
                <p className="mt-2 text-sm text-white/75">
                  Latest: {latest?.accuracy.toFixed(1)}%
                  {previous ? (
                    <span className={delta >= 0 ? "text-emerald-200" : "text-amber-200"}>
                      {" "}
                      ({delta >= 0 ? "+" : ""}
                      {delta.toFixed(1)})
                    </span>
                  ) : null}
                </p>
              </>
            )}
          </div>
          <div className="rounded-lg border border-white/10 bg-black/20 p-3 text-sm text-white/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/60">Avg think time</span>
              <span className="text-white">{timing ? formatThinkTime(timing.averageThinkTimeMs) : "n/a"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/60">Fast moves (&lt;5s)</span>
              <span className="text-white">{timing ? `${timing.fastMoveRate.toFixed(1)}%` : "n/a"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/60">Mistakes made fast</span>
              <span className="text-white">{timing ? `${timing.fastMistakeRate.toFixed(1)}%` : "n/a"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/60">Timing samples</span>
              <span className="text-white">{timing ? timing.sampleCount : 0}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
