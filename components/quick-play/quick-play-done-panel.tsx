"use client";

type QuickPlayDoneTierRow = {
  key: string;
  label: string;
  count: number;
  ratio: number;
};

type QuickPlayDoneCriticalMoment = {
  puzzleIndex: number;
  san: string;
  lossCp: number;
};

type QuickPlayDonePanelProps = {
  setCompleteText: string;
  completedPuzzles: number;
  totalPuzzles: number;
  puzzlesCompletedText: string;
  setAccuracyText: string;
  setAccuracyValue: string;
  trendText: string;
  trendLabel: string;
  trendDeltaValue: string;
  verdictDistributionText: string;
  tierRows: QuickPlayDoneTierRow[];
  topCriticalMomentsText: string;
  criticalMoments: QuickPlayDoneCriticalMoment[];
  puzzleText: string;
  noMajorDropsText: string;
  nextFocus: string;
  focusRecommendationTargetCount: number | null;
  continuePlanText: string;
  runFixPackText: string;
  reviewWeakPositionsText: string;
  needMoreDataText: string;
  onContinuePlan: () => void;
  onRunFixPack: () => void;
  onRunSpacedReview: () => void;
  restartSessionText: string;
  backToDashboardText: string;
  onRestart: () => void;
  onBackToDashboard: () => void;
};

export function QuickPlayDonePanel(props: QuickPlayDonePanelProps) {
  return (
    <div className="mx-auto max-w-3xl text-white">
      <h1 className="mb-2 text-2xl">{props.setCompleteText}</h1>
      <p className="mb-6 text-white/60">
        {props.completedPuzzles} / {props.totalPuzzles} {props.puzzlesCompletedText}
      </p>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-white/10 bg-[#161616] px-3 py-2">
          <div className="mb-1 text-[11px] text-white/55">{props.setAccuracyText}</div>
          <div className="text-xl font-semibold">{props.setAccuracyValue}</div>
        </div>
        <div className="rounded-md border border-white/10 bg-[#161616] px-3 py-2">
          <div className="mb-1 text-[11px] text-white/55">{props.trendText}</div>
          <div className="text-xl font-semibold">
            {props.trendLabel} ({props.trendDeltaValue})
          </div>
        </div>
      </div>

      <div className="mb-5 rounded-md border border-white/10 bg-[#161616] px-3 py-3">
        <div className="mb-2 text-[11px] uppercase tracking-[0.08em] text-white/55">
          {props.verdictDistributionText}
        </div>
        <div className="space-y-2">
          {props.tierRows.map((tier) => (
            <div key={tier.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-white/80">{tier.label}</span>
                <span className="text-white/60">{tier.count}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-white/70" style={{ width: `${tier.ratio}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-5 rounded-md border border-white/10 bg-[#161616] px-3 py-3">
        <div className="mb-2 text-[11px] uppercase tracking-[0.08em] text-white/55">
          {props.topCriticalMomentsText}
        </div>
        {props.criticalMoments.length === 0 ? (
          <p className="text-sm text-white/65">{props.noMajorDropsText}</p>
        ) : (
          <div className="space-y-2 text-sm">
            {props.criticalMoments.map((moment, index) => (
              <div
                key={`critical-${index}`}
                className="flex items-center justify-between gap-3"
              >
                <span className="text-white/85">
                  {props.puzzleText} {moment.puzzleIndex}: {moment.san}
                </span>
                <span className="text-white/60">-{moment.lossCp.toFixed(0)} cp</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-6 rounded-md border border-emerald-300/25 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-100/90">
        {props.nextFocus}
      </div>

      {props.focusRecommendationTargetCount !== null ? (
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={props.onContinuePlan}
            className="w-full rounded-md border border-emerald-300/25 bg-emerald-500/20 px-4 py-2 text-sm text-emerald-100 transition-colors hover:bg-emerald-500/30"
          >
            {props.continuePlanText} ({props.focusRecommendationTargetCount} positions)
          </button>
          <button
            type="button"
            onClick={props.onRunFixPack}
            className="w-full rounded-md border border-amber-300/25 bg-amber-500/15 px-4 py-2 text-sm text-amber-100 transition-colors hover:bg-amber-500/25"
          >
            {props.runFixPackText}
          </button>
          <button
            type="button"
            onClick={props.onRunSpacedReview}
            className="w-full rounded-md border border-sky-300/25 bg-sky-500/15 px-4 py-2 text-sm text-sky-100 transition-colors hover:bg-sky-500/25"
          >
            {props.reviewWeakPositionsText}
          </button>
        </div>
      ) : (
        <div className="mb-3 rounded-md border border-white/10 bg-[#161616] px-3 py-2.5 text-xs text-white/70">
          {props.needMoreDataText}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={props.onRestart}
          className="w-full rounded-md border border-white/10 bg-[#1a1a1a] px-4 py-2 text-sm text-white transition-colors hover:bg-[#252525] sm:w-auto"
        >
          {props.restartSessionText}
        </button>
        <button
          type="button"
          onClick={props.onBackToDashboard}
          className="w-full rounded-md border border-white/10 bg-[#1a1a1a] px-4 py-2 text-sm text-white transition-colors hover:bg-[#252525] sm:w-auto"
        >
          {props.backToDashboardText}
        </button>
      </div>
    </div>
  );
}
