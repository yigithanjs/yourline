"use client";

import type {
  AnalysisBoardReviewSummaryBySide,
  AnalysisBoardSideReviewSummary,
} from "@/lib/analysis-board-review";

export type AnalysisBoardReviewSummaryLabels = {
  computerAnalysisSummary: string;
  computerAnalysisSummaryHint: string;
  white: string;
  black: string;
  accuracy: string;
  avgCpl: string;
  inaccuracy: string;
  mistake: string;
  blunder: string;
  noAnalyzedMovesForSide: string;
};

type AnalysisBoardReviewSummaryPanelProps = {
  labels: AnalysisBoardReviewSummaryLabels;
  summaryBySide: AnalysisBoardReviewSummaryBySide;
  sideGridClassName?: string;
};

function AnalysisBoardSideSummary(props: {
  labels: AnalysisBoardReviewSummaryLabels;
  side: "white" | "black";
  summary: AnalysisBoardSideReviewSummary;
}) {
  const title =
    props.side === "white" ? props.labels.white : props.labels.black;
  const dotClass =
    props.side === "white"
      ? "bg-white border-white/70"
      : "bg-black border-white/30";

  return (
    <div className="rounded-md border border-white/10 bg-black/20 px-3 py-2.5">
      <div className="mb-2 flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full border ${dotClass}`} />
        <span className="text-[12px] font-semibold text-white/90">{title}</span>
      </div>
      {props.summary.total > 0 ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          <div className="text-white/70">{props.labels.accuracy}</div>
          <div className="font-semibold text-emerald-100">
            {props.summary.accuracyPercent}%
          </div>
          <div className="text-white/70">{props.labels.avgCpl}</div>
          <div className="font-semibold text-white/85">
            {props.summary.averageCpLoss}
          </div>
          <div className="text-yellow-100">{props.labels.inaccuracy}</div>
          <div className="font-semibold text-yellow-100">
            {props.summary.inaccuracy}
          </div>
          <div className="text-orange-100">{props.labels.mistake}</div>
          <div className="font-semibold text-orange-100">
            {props.summary.mistake}
          </div>
          <div className="text-red-100">{props.labels.blunder}</div>
          <div className="font-semibold text-red-100">
            {props.summary.blunder}
          </div>
        </div>
      ) : (
        <div className="text-[11px] text-white/55">
          {props.labels.noAnalyzedMovesForSide}
        </div>
      )}
    </div>
  );
}

export function AnalysisBoardReviewSummaryPanel({
  labels,
  summaryBySide,
  sideGridClassName = "grid-cols-1 gap-2",
}: AnalysisBoardReviewSummaryPanelProps) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/15 p-3">
      <div className="text-[11px] font-semibold tracking-wide text-white/80">
        {labels.computerAnalysisSummary}
      </div>
      {summaryBySide.total > 0 ? (
        <div className={`mt-2 grid ${sideGridClassName}`}>
          <AnalysisBoardSideSummary
            labels={labels}
            side="white"
            summary={summaryBySide.white}
          />
          <AnalysisBoardSideSummary
            labels={labels}
            side="black"
            summary={summaryBySide.black}
          />
        </div>
      ) : (
        <div className="mt-2 text-[11px] text-white/55">
          {labels.computerAnalysisSummaryHint}
        </div>
      )}
    </div>
  );
}
