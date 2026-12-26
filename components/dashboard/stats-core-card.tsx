"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, Crown, Flame, Repeat2, Swords, Wrench } from "lucide-react";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";
import { getStatsSummary } from "@/lib/stats-summary";

function formatLastTrained(createdAt: number | null): string {
  if (!createdAt) return "No sessions yet";
  return new Date(createdAt).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function PackButton({
  href,
  title,
  positionsLabel,
}: {
  href: string;
  title: string;
  positionsLabel: string;
}) {
  const baseClass =
    "border-emerald-200/35 bg-[linear-gradient(145deg,rgba(16,185,129,0.3),rgba(4,120,87,0.45))] text-emerald-50 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(16,185,129,0.24)]";

  return (
    <Link
      href={href}
      className={`inline-flex min-h-[86px] items-center justify-center rounded-xl border px-5 py-4.5 text-center transition-all duration-200 ${baseClass}`}
    >
      <span className="flex flex-col items-center gap-1">
        <span className="text-sm sm:text-[15px] font-black uppercase tracking-[0.07em]">{title}</span>
        <span className="text-xs sm:text-[13px] font-semibold tracking-[0.02em] text-current/85">{positionsLabel}</span>
      </span>
    </Link>
  );
}

function SideMetricCard({
  label,
  value,
  footnote,
}: {
  label: string;
  value: string | number;
  footnote?: string;
}) {
  return (
    <article className="rounded-xl border border-white/15 bg-[linear-gradient(145deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02))] p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.11em] text-white/65">{label}</p>
      <p className="mt-1 text-2xl leading-none font-black text-white">{value}</p>
      {footnote ? <p className="mt-1 text-[11px] text-white/55">{footnote}</p> : null}
    </article>
  );
}

export function StatsCoreCard() {
  const {
    sessions,
    localSessionTotal,
    dailyQuestHistory,
    cloudProgressCounters,
    srsCounts,
    refreshedAt,
  } = useDashboardTrainingData();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const summary = useMemo(
    () =>
      getStatsSummary(
        {
          sessions: hydrated ? sessions : [],
          localSessionTotal: hydrated ? localSessionTotal : 0,
          dailyQuestHistory: hydrated ? dailyQuestHistory : { days: {} },
          cloudProgressCounters: hydrated ? cloudProgressCounters : null,
        },
        refreshedAt,
      ),
    [
      hydrated,
      sessions,
      localSessionTotal,
      dailyQuestHistory,
      cloudProgressCounters,
      refreshedAt,
    ],
  );

  return (
    <section className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4">
          <article className="relative overflow-hidden rounded-2xl border border-white/15 bg-[linear-gradient(145deg,rgba(19,26,38,0.96),rgba(27,41,66,0.92)_55%,rgba(17,69,64,0.88)_100%)] p-5 sm:p-6 shadow-[0_20px_36px_rgba(0,0,0,0.28)]">
            <BookOpen className="pointer-events-none absolute right-3 top-2 h-16 w-16 text-white/15" />
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Choose your session</h2>
            <p className="mt-2 text-base sm:text-lg font-semibold text-white/80">{srsCounts.activeDue
              ? "Try one position or choose a longer session."
              : "You’re caught up on active reviews."}</p>

            {srsCounts.activeDue > 0 && <div className="mt-8">
              <Link href="/train/review-due?mode=active&limit=1&source=review_lab"
                className="inline-flex rounded-xl bg-emerald-300 px-5 py-3 font-bold text-emerald-950 transition hover:bg-emerald-200 focus-visible:outline-2">
                Review one position
              </Link>
              <div className="mt-8 grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-3">
                <PackButton
                  href="/train/review-due?mode=active&limit=3&source=review_lab"
                  title="Quick Repair"
                  positionsLabel="Up to 3 positions"
                />
                <PackButton
                  href="/train/review-due?mode=active&limit=6&source=review_lab"
                  title="Balanced Repair"
                  positionsLabel="Up to 6 positions"
                />
                <PackButton
                  href="/train/review-due?mode=active&limit=10&source=review_lab"
                  title="Deep Repair"
                  positionsLabel="Up to 10 positions"
                />
              </div>
            </div>}
          </article>
          <details className="group rounded-2xl border border-white/10 bg-white/[0.035] px-5 open:pb-5">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-4 text-sm font-semibold text-white/90 focus-visible:outline-2 focus-visible:outline-emerald-300 [&::-webkit-details-marker]:hidden">
              <Repeat2 size={18} className="text-emerald-300" aria-hidden />
              Review history and queue totals
              <ChevronDown size={18} className="ml-auto text-white/60 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
          <div className="mt-3 grid grid-cols-1 gap-4 min-[520px]:grid-cols-2">
            <article className="relative overflow-hidden rounded-2xl border border-emerald-200/35 bg-[linear-gradient(140deg,rgba(16,185,129,0.26),rgba(5,46,22,0.9)_70%)] p-4 sm:p-5 shadow-[0_14px_32px_rgba(16,185,129,0.2)]">
              <Swords className="pointer-events-none absolute right-2 top-1 h-16 w-16 text-emerald-100/20" />
              <div className="flex items-center gap-2 text-emerald-50">
                <Wrench size={16} />
                <p className="text-sm font-black uppercase tracking-[0.06em]">Active Weaknesses</p>
              </div>
              <p className="mt-3 text-4xl leading-none font-black text-white">{srsCounts.activeTotal}</p>
              <p className="mt-1 text-sm font-semibold text-emerald-100/80">Due now: {srsCounts.activeDue}</p>
            </article>

            <article className="relative overflow-hidden rounded-2xl border border-cyan-200/35 bg-[linear-gradient(140deg,rgba(34,211,238,0.22),rgba(12,35,72,0.92)_70%)] p-4 sm:p-5 shadow-[0_14px_32px_rgba(34,211,238,0.2)]">
              <Crown className="pointer-events-none absolute right-2 top-1 h-16 w-16 text-cyan-100/20" />
              <div className="flex items-center gap-2 text-cyan-50">
                <Repeat2 size={16} />
                <p className="text-sm font-black uppercase tracking-[0.06em]">Fixed Weaknesses</p>
              </div>
              <p className="mt-3 text-4xl leading-none font-black text-white">{srsCounts.fixedTotal}</p>
              <p className="mt-1 text-sm font-semibold text-cyan-100/80">Due for retention: {srsCounts.fixedDue}</p>
            </article>
          </div>
          </details>
        </div>

        <aside className="space-y-3 xl:flex xl:h-full xl:flex-col">
          <article className="rounded-2xl border border-white/15 bg-[linear-gradient(145deg,rgba(23,26,36,0.95),rgba(42,33,57,0.88)_100%)] px-4 pt-1 py-4 shadow-[0_14px_30px_rgba(0,0,0,0.25)] xl:flex xl:flex-1 xl:flex-col">
            <div className="mt-3 space-y-2">
              <SideMetricCard label="Total sessions" value={summary.totalSessions} />
              <article className="relative overflow-hidden rounded-xl border border-[#ff7a1a55] bg-[linear-gradient(145deg,rgba(255,122,26,0.16),rgba(48,28,12,0.96)_45%,rgba(29,20,12,0.98)_100%)] p-3">
                <div className="absolute -right-4 -bottom-5 opacity-20 pointer-events-none">
                  <Flame size={70} fill="#ff7a1a" strokeWidth={0} />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-[0.11em] text-[#ffb174]">Daily streak</p>
                <p className="mt-1 text-2xl font-black text-[#ff7a1a]">{summary.streakDays}</p>
                <p className="text-[11px] text-[#ffb174]/85">{summary.streakSubtitle}</p>
              </article>
            </div>
            <div className="mt-4 border-t border-white/12 pt-4 xl:mt-auto">
              <div className="flex items-center gap-2 text-cyan-100/90">
                <Repeat2 size={15} />
                <p className="text-sm font-black uppercase tracking-[0.06em]">Spaced repetition</p>
              </div>
              <p className="mt-2 text-xs text-white/75">{srsCounts.fixedDue
                ? "Revisit up to five previously repaired positions."
                : "No retention reviews due right now."}</p>
              {srsCounts.fixedDue > 0 && <Link
                href="/train/review-due?mode=fixed&limit=5&source=review_lab"
                className="mt-3 inline-flex w-full items-center justify-center rounded-lg border border-cyan-200/35 bg-[linear-gradient(145deg,rgba(34,211,238,0.24),rgba(3,105,161,0.45))] px-4 py-2.5 text-sm font-black text-cyan-50 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(34,211,238,0.22)]"
              >
                Start retention review
              </Link>}
            </div>
          </article>

          <article className="rounded-2xl border border-white/15 bg-[linear-gradient(145deg,rgba(20,33,57,0.86),rgba(20,43,35,0.82)_100%)] p-4 shadow-[0_14px_26px_rgba(0,0,0,0.22)]">
            <p className="text-[11px] font-black uppercase tracking-[0.09em] text-white/70">Last trained</p>
            <p className="mt-1 text-sm font-semibold text-white/90">{formatLastTrained(summary.latestSessionAt)}</p>
            <p className="mt-2 text-xs text-white/70">Open a pack when you are ready to lock in.</p>
          </article>
        </aside>
      </div>
    </section>
  );
}
