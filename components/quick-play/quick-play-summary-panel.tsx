"use client";

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

type QuickPlaySummaryPanelProps = {
  summaryEndedEarly: boolean;
  noUserMovesSummary: boolean;
  partialAttemptText: string;
  summaryTitle: string;
  summarySubtitle: string;
  comparisonCardClass: string;
  didYouPlayBetterText: string;
  comparisonHeadline: string;
  showAccuracyBoxes: boolean;
  yourPerspectiveLabel: string;
  userAccuracyLabel: string | null;
  masterDisplayName: string;
  masterAccuracyLabel: string | null;
  comparisonMetrics?: ReactNode;
  comparisonDetail: string;
  masterReferenceStatusClass: string;
  masterReferenceStatusLine: string;
  showSummaryScoreGuide?: boolean;
  onToggleSummaryScoreGuide?: () => void;
  summaryScoreGuideToggle?: string;
  summaryScoreGuideTitle?: string;
  summaryUserScoreGuide?: string;
  summaryMasterScoreGuide?: string;
  scoreGuideContent?: ReactNode;
  exploreMasterText: string;
  onContinue: () => void;
  continueDisabled: boolean;
  continueText: string;
  calculatingText: string;
};

export function QuickPlaySummaryPanel(props: QuickPlaySummaryPanelProps) {
  return (
    <>
      {props.summaryEndedEarly && (
        <div className="mb-3 rounded-md border border-amber-300/35 bg-amber-500/12 px-3 py-2 text-[11px] uppercase tracking-[0.08em] text-amber-100/90">
          {props.partialAttemptText}
        </div>
      )}
      {props.noUserMovesSummary ? (
        <>
          <p className="mb-1 text-xl font-semibold leading-tight text-white">
            {props.summaryTitle}
          </p>
          <p className="mb-4 text-sm text-white/85">{props.summarySubtitle}</p>
        </>
      ) : (
        <div className={`mb-3 rounded-xl border px-3 py-3 ${props.comparisonCardClass}`}>
          <div className="mb-1 text-[10px] uppercase tracking-[0.08em] text-white/60">
            {props.didYouPlayBetterText}
          </div>
          <p className="mb-2 text-2xl font-black leading-tight text-white md:text-3xl">
            {props.comparisonHeadline}
          </p>
          {props.comparisonMetrics ?? (props.showAccuracyBoxes && (
            <div className="mb-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="rounded-lg border border-white/15 bg-black/20 px-2 py-2 text-center">
                <div className="text-[10px] uppercase tracking-[0.08em] text-white/60">
                  {props.yourPerspectiveLabel}
                </div>
                <div className="text-lg font-black leading-none text-white">
                  {props.userAccuracyLabel ?? "--"}
                </div>
              </div>
              <div className="text-[11px] uppercase tracking-[0.08em] text-white/50">vs</div>
              <div className="rounded-lg border border-white/15 bg-black/20 px-2 py-2 text-center">
                <div className="text-[10px] uppercase tracking-[0.08em] text-white/60">
                  {props.masterDisplayName}
                </div>
                <div className="text-sm font-black leading-none text-white md:text-lg">
                  {props.masterAccuracyLabel ?? "--"}
                </div>
              </div>
            </div>
          ))}
          {props.comparisonDetail ? (
            <p className="text-sm text-white/85">{props.comparisonDetail}</p>
          ) : null}
          {props.masterReferenceStatusLine ? (
            <div
              className={`mt-2 inline-flex items-center rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] ${props.masterReferenceStatusClass}`}
            >
              {props.masterReferenceStatusLine}
            </div>
          ) : null}
          {props.onToggleSummaryScoreGuide && <div className="mt-3">
            <button
              type="button"
              onClick={props.onToggleSummaryScoreGuide}
              className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#dcb36d] transition hover:text-[#f4dfb7]"
            >
              <span>{props.summaryScoreGuideToggle}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  props.showSummaryScoreGuide ? "rotate-180" : ""
                }`}
              />
            </button>
            {props.showSummaryScoreGuide ? (
              <div className="mt-3 rounded-xl border border-white/10 bg-black/18 p-3">
                <div className="text-[10px] uppercase tracking-[0.12em] text-[#dcb36d]">
                  {props.summaryScoreGuideTitle}
                </div>
                {props.scoreGuideContent ?? <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs leading-5 text-white/70">
                    <div className="mb-1 font-semibold uppercase tracking-[0.08em] text-white/56">
                      {props.yourPerspectiveLabel}
                    </div>
                    {props.summaryUserScoreGuide}
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs leading-5 text-white/70">
                    <div className="mb-1 font-semibold uppercase tracking-[0.08em] text-white/56">
                      {props.masterDisplayName}
                    </div>
                    {props.summaryMasterScoreGuide}
                  </div>
                </div>}
              </div>
            ) : null}
          </div>}
        </div>
      )}
      <div className="text-sm text-white/80">{props.exploreMasterText}</div>
      <button
        onClick={props.onContinue}
        disabled={props.continueDisabled}
        className="mt-6 w-full rounded-md border border-emerald-300/20 bg-emerald-500/85 px-4 py-3 text-sm font-medium text-white shadow-[0_0_22px_rgba(16,185,129,0.16)] transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-emerald-500/30 disabled:opacity-60"
      >
        {props.continueDisabled ? props.calculatingText : props.continueText}
      </button>
    </>
  );
}
