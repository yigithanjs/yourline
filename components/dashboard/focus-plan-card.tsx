"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { confidenceLabel } from "@/lib/confidence";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";

const FOCUS_DISMISS_KEY = "yourline.trainingFocus.dismissed.v1";

function readDismissedCreatedAt(): number | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(FOCUS_DISMISS_KEY);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function dismissFocusCard(createdAt: number) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(FOCUS_DISMISS_KEY, String(createdAt));
}

function restoreFocusCard() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(FOCUS_DISMISS_KEY);
}

export function FocusPlanCard() {
  const { focus } = useDashboardTrainingData();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const dismissedCreatedAt = readDismissedCreatedAt();
    setHidden(
      Boolean(focus && dismissedCreatedAt !== null && dismissedCreatedAt === focus.createdAt),
    );
  }, [focus]);

  if (hidden && focus) {
    return (
      <section className="rounded-2xl border border-white/10 bg-[#151515] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm text-white/70">Focus card hidden.</p>
          <button
            type="button"
            onClick={() => {
              restoreFocusCard();
              setHidden(false);
            }}
            className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs uppercase tracking-[0.08em] text-white/85 hover:bg-white/10"
          >
            Re-open focus card
          </button>
        </div>
      </section>
    );
  }

  if (hidden) return null;

  if (!focus) {
    return (
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_44%)]" />
        <div className="relative">
          <p className="text-[11px] uppercase tracking-[0.12em] text-emerald-300/80">Your focus</p>
          <h3 className="mt-2 text-white text-lg sm:text-xl font-semibold">No focus plan yet</h3>
          <p className="mt-2 text-sm text-white/65">
            Complete one set to unlock an adaptive 8-position training recommendation.
          </p>
          <div className="mt-4">
            <Link
              href="/train/quick-play"
              className="inline-flex items-center justify-center rounded-md border border-emerald-300/25 bg-emerald-500/15 px-4 py-2 text-sm font-medium uppercase tracking-[0.08em] text-emerald-100 hover:bg-emerald-500/25"
            >
              Start Quick Play
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden rounded-2xl border border-emerald-300/25 bg-[linear-gradient(155deg,#131313_0%,#171717_35%,#102218_100%)] p-5 sm:p-6">
      <button
        type="button"
        onClick={() => {
          dismissFocusCard(focus.createdAt);
          setHidden(true);
        }}
        className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white/70 hover:bg-white/10"
        aria-label="Dismiss focus card"
      >
        <X size={14} />
      </button>

      <div className="max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.12em] text-emerald-300/85">Your focus</p>
        <h3 className="mt-2 text-white text-lg sm:text-xl font-semibold leading-tight">
          {focus.label} {"->"} Start {focus.targetCount}-position set
        </h3>
        <p className="mt-2 text-sm text-white/75">
          {focus.reason}
          {confidenceLabel(focus.confidence) === "low"
            ? " Confidence is still low, so treat this as a starter drill."
            : ""}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-md border border-white/15 bg-white/5 px-2 py-1 text-white/80">
            Confidence: {typeof focus.confidence === "number" ? `${focus.confidence.toFixed(1)}%` : "n/a"}
          </span>
          <span className="rounded-md border border-white/15 bg-white/5 px-2 py-1 text-white/80">
            Sample: {typeof focus.sampleSize === "number" ? focus.sampleSize : "n/a"}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          href="/train/focus"
          className="inline-flex items-center justify-center rounded-md border border-emerald-300/25 bg-emerald-500/20 px-4 py-2 text-sm font-medium uppercase tracking-[0.08em] text-emerald-100 hover:bg-emerald-500/30"
        >
          Start {focus.targetCount}-position set
        </Link>
        <Link
          href="/train/fix-pack"
          className="inline-flex items-center justify-center rounded-md border border-amber-300/25 bg-amber-500/15 px-4 py-2 text-sm font-medium uppercase tracking-[0.08em] text-amber-100 hover:bg-amber-500/25"
        >
          Run 3-position fix pack
        </Link>
      </div>
    </section>
  );
}

