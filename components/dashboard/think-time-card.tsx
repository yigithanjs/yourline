"use client";

import { useMemo } from "react";
import {
  type SessionTimingStats,
  type TrainingSessionEntry,
} from "@/lib/training-session-storage";
import { formatThinkTime } from "@/lib/training-timing";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type AggregateTiming = {
  sampleCount: number;
  averageThinkTimeMs: number;
  fastMoveRate: number;
  slowMoveRate: number;
  fastMistakeRate: number;
};

function aggregateTiming(sessions: TrainingSessionEntry[]): AggregateTiming | null {
  let sampleCount = 0;
  let weightedThinkTime = 0;
  let weightedFast = 0;
  let weightedSlow = 0;
  let weightedFastMistake = 0;

  sessions.forEach((session) => {
    const timing = session.timingStats as SessionTimingStats | null | undefined;
    if (!timing || timing.sampleCount <= 0) return;
    sampleCount += timing.sampleCount;
    weightedThinkTime += timing.averageThinkTimeMs * timing.sampleCount;
    weightedFast += timing.fastMoveRate * timing.sampleCount;
    weightedSlow += timing.slowMoveRate * timing.sampleCount;
    weightedFastMistake += timing.fastMistakeRate * timing.sampleCount;
  });

  if (sampleCount <= 0) return null;
  return {
    sampleCount,
    averageThinkTimeMs: Math.round(weightedThinkTime / sampleCount),
    fastMoveRate: weightedFast / sampleCount,
    slowMoveRate: weightedSlow / sampleCount,
    fastMistakeRate: weightedFastMistake / sampleCount,
  };
}

export function ThinkTimeCard() {
  const { sessions } = useDashboardTrainingData();

  const timing = useMemo(() => aggregateTiming(sessions), [sessions]);

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Time-to-move analytics</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Thinking speed vs outcomes</h3>

      {!timing ? (
        <p className="mt-4 text-sm text-white/65">
          No timing telemetry yet. Complete one full set to unlock this module.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2.5">
              <div className="text-[11px] uppercase tracking-[0.08em] text-white/60">Avg think time</div>
              <div className="mt-1 text-white font-semibold">
                {formatThinkTime(timing.averageThinkTimeMs)}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2.5">
              <div className="text-[11px] uppercase tracking-[0.08em] text-white/60">Samples</div>
              <div className="mt-1 text-white font-semibold">{timing.sampleCount}</div>
            </div>
          </div>
          <div className="mt-3 text-sm text-white/75 space-y-1">
            <p>Fast moves (&lt;5s): {timing.fastMoveRate.toFixed(1)}%</p>
            <p>Slow moves (&gt;=20s): {timing.slowMoveRate.toFixed(1)}%</p>
            <p>Mistakes made fast: {timing.fastMistakeRate.toFixed(1)}%</p>
          </div>
        </>
      )}
    </section>
  );
}
