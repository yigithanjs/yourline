"use client";

import { useMemo } from "react";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type Point = {
  x: number;
  y: number;
  label: string;
  accuracy: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function buildTimelinePoints(sessions: TrainingSessionEntry[]): Point[] {
  const source = [...sessions]
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-20);
  if (!source.length) return [];
  const min = Math.min(...source.map((session) => clamp(session.setAccuracy, 0, 100)));
  const max = Math.max(...source.map((session) => clamp(session.setAccuracy, 0, 100)));
  const centerLine = max === min;

  return source.map((session, idx) => {
    const x = source.length === 1 ? 0 : idx / (source.length - 1);
    const accuracy = clamp(session.setAccuracy, 0, 100);
    const y = centerLine ? 0.5 : 1 - accuracy / 100;
    const date = new Date(session.createdAt);
    return {
      x,
      y,
      label: `${date.getMonth() + 1}/${date.getDate()}`,
      accuracy,
    };
  });
}

export function AccuracyTimelineCard() {
  const { sessions } = useDashboardTrainingData();

  const points = useMemo(() => buildTimelinePoints(sessions), [sessions]);
  const path = useMemo(() => {
    if (!points.length) return "";
    return points
      .map((point, idx) => {
        const x = 24 + point.x * 260;
        const y = 12 + point.y * 88;
        return `${idx === 0 ? "M" : "L"} ${x} ${y}`;
      })
      .join(" ");
  }, [points]);

  const latest = points[points.length - 1];
  const previous = points.length >= 2 ? points[points.length - 2] : null;
  const trend = latest && previous ? latest.accuracy - previous.accuracy : 0;
  const referenceBands = [60, 70, 80];

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Accuracy timeline</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Last 20 sessions</h3>

      {!points.length ? (
        <p className="mt-4 text-sm text-white/65">No timeline data yet. Finish a session to start tracking.</p>
      ) : (
        <>
          <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-2">
            <svg viewBox="0 0 300 120" className="w-full h-[140px]" role="img" aria-label="Accuracy timeline">
              <defs>
                <linearGradient id="acc-line" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="rgba(250,204,21,0.9)" />
                  <stop offset="100%" stopColor="rgba(16,185,129,0.9)" />
                </linearGradient>
              </defs>
              <rect x="24" y="12" width="260" height="88" rx="8" fill="rgba(255,255,255,0.02)" />
              {referenceBands.map((band) => {
                const y = 12 + (1 - band / 100) * 88;
                return (
                  <g key={`band-${band}`}>
                    <line
                      x1="24"
                      x2="284"
                      y1={y}
                      y2={y}
                      stroke="rgba(255,255,255,0.12)"
                      strokeDasharray="4 4"
                    />
                    <text x="4" y={y + 3} fill="rgba(255,255,255,0.45)" fontSize="10">
                      {band}
                    </text>
                  </g>
                );
              })}
              <path d={path} fill="none" stroke="url(#acc-line)" strokeWidth="2.5" strokeLinecap="round" />
              {points.map((point, idx) => {
                const cx = 24 + point.x * 260;
                const cy = 12 + point.y * 88;
                return (
                  <circle
                    key={`pt-${idx}`}
                    cx={cx}
                    cy={cy}
                    r={3}
                    fill="rgba(255,255,255,0.9)"
                  />
                );
              })}
            </svg>
          </div>
          <div className="mt-3 text-sm text-white/75">
            Latest: {latest?.accuracy.toFixed(1)}%
            {previous ? (
              <span className={trend >= 0 ? "text-emerald-200" : "text-amber-200"}>
                {" "}
                ({trend >= 0 ? "+" : ""}
                {trend.toFixed(1)} vs previous)
              </span>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
