"use client";

import Link from "next/link";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

type SpacedRepetitionCardProps = {
  compact?: boolean;
};

export function SpacedRepetitionCard({ compact = false }: SpacedRepetitionCardProps) {
  const {
    srsCounts: { due, queued },
  } = useDashboardTrainingData();

  if (compact) {
    return (
      <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
        <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Spaced repetition</p>
        <h3 className="mt-1 text-white text-lg font-semibold">Due reviews</h3>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-amber-300/20 bg-amber-500/5 px-3 py-2.5">
            <div className="text-[11px] uppercase tracking-[0.08em] text-amber-100/75">Due now</div>
            <div className="mt-1 text-lg font-semibold text-amber-100">{due}</div>
          </div>
          <div className="rounded-lg border border-white/15 bg-white/5 px-3 py-2.5">
            <div className="text-[11px] uppercase tracking-[0.08em] text-white/65">Queued</div>
            <div className="mt-1 text-lg font-semibold text-white">{queued}</div>
          </div>
        </div>
        <div className="mt-4">
          <Link
            href="/train/review-due"
            className="inline-flex items-center justify-center rounded-md border border-emerald-300/25 bg-emerald-500/15 px-4 py-2 text-sm text-emerald-100 hover:bg-emerald-500/25"
          >
            Continue reviews
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Spaced repetition</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Weak-position queue</h3>
      <p className="mt-3 text-sm text-white/70">
        Review positions you previously struggled with on a recurring schedule.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border border-amber-300/20 bg-amber-500/5 px-3 py-2.5">
          <div className="text-[11px] uppercase tracking-[0.08em] text-amber-100/75">Due now</div>
          <div className="mt-1 text-lg font-semibold text-amber-100">{due}</div>
        </div>
        <div className="rounded-lg border border-white/15 bg-white/5 px-3 py-2.5">
          <div className="text-[11px] uppercase tracking-[0.08em] text-white/65">Queued</div>
          <div className="mt-1 text-lg font-semibold text-white">{queued}</div>
        </div>
      </div>
      <div className="mt-4">
        <Link
          href="/train/review-due"
          className="inline-flex items-center justify-center rounded-md border border-emerald-300/25 bg-emerald-500/15 px-4 py-2 text-sm text-emerald-100 hover:bg-emerald-500/25"
        >
          Review weak positions
        </Link>
      </div>
    </section>
  );
}
