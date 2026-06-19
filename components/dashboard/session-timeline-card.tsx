"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  type TrainingSessionEntry,
  type TrainingSessionMode,
} from "@/lib/training-session-storage";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type TimelineFilter = "all" | "quick_play" | "set" | "focus" | "guess_the_move";
type SessionTimelineVariant = "compact" | "full";

function modeLabel(mode: TrainingSessionMode): string {
  if (mode === "quick_play") return "Quick Play";
  if (mode === "set") return "Set";
  if (mode === "guess_the_move") return "Guess The Move";
  return "Focus/Fix";
}

function resolveReplayHref(session: TrainingSessionEntry): string {
  if (session.mode === "quick_play") return "/train/quick-play";
  if (session.mode === "guess_the_move") return "/train/guess-the-move";
  if (session.mode === "set" && session.setId) {
    if (session.setId.startsWith("tp-")) {
      const lessonId = session.setId.slice(3).trim();
      if (lessonId.length > 0) return `/train/lesson/${lessonId}`;
    }
    if (session.setId.startsWith("lesson:")) {
      const lessonId = session.setId.slice("lesson:".length).trim();
      if (lessonId.length > 0) return `/train/lesson/${lessonId}`;
    }
    return "/dashboard";
  }
  if (session.mode === "focus" && session.setId === "fix-pack") return "/train/fix-pack";
  return "/train/focus";
}

function formatTimestamp(createdAt: number): string {
  return new Date(createdAt).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SessionTimelineCard({
  variant = "full",
}: {
  variant?: SessionTimelineVariant;
}) {
  const { sessions } = useDashboardTrainingData();
  const [filter, setFilter] = useState<TimelineFilter>("all");

  const filtered = useMemo(() => {
    if (variant === "compact") {
      return sessions.slice(0, 3);
    }
    const source =
      filter === "all"
        ? sessions
        : sessions.filter((session) => session.mode === filter);
    return source.slice(0, 10);
  }, [filter, sessions, variant]);

  const isCompact = variant === "compact";

  return (
    <section
      className={`rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6 ${
        isCompact ? "" : "h-[520px] flex flex-col"
      }`}
    >
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div>
          <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Session timeline</p>
          <h3 className="mt-1 text-white text-lg font-semibold">
            {isCompact ? "Recent sessions" : "Recent training sessions"}
          </h3>
        </div>
      </div>

      {isCompact ? null : (
        <div className="mt-4 flex flex-wrap items-center gap-2 shrink-0">
          {([
            { key: "all", label: "All" },
            { key: "quick_play", label: "Quick Play" },
            { key: "set", label: "Set" },
            { key: "guess_the_move", label: "Guess The Move" },
            { key: "focus", label: "Focus/Fix Pack" },
          ] as const).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`rounded-md border px-3 py-1.5 text-xs uppercase tracking-[0.08em] ${
                filter === item.key
                  ? "border-emerald-300/30 bg-emerald-500/15 text-emerald-100"
                  : "border-white/15 bg-white/5 text-white/70 hover:bg-white/10"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="mt-4 text-sm text-white/65">No session history yet. Finish one set to populate this timeline.</p>
      ) : (
        <div className={`mt-4 ${isCompact ? "" : "min-h-0 flex-1 overflow-y-auto pr-1"}`}>
          <ul className="space-y-2">
            {filtered.map((session) => (
              <li
                key={session.id}
                className="rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-white/60">
                    <span>{modeLabel(session.mode)}</span>
                    <span>-</span>
                    <span>{formatTimestamp(session.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm text-white/85 truncate">
                    {session.setTitle ?? "Training session"} - {session.setAccuracy.toFixed(1)}%
                  </p>
                  {session.focus ? (
                    <p className="mt-1 text-xs text-white/60 truncate">Focus: {session.focus.label}</p>
                  ) : null}
                </div>
                <Link
                  href={resolveReplayHref(session)}
                  className="inline-flex shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs uppercase tracking-[0.08em] text-white/80 hover:bg-white/10"
                >
                  Replay
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
