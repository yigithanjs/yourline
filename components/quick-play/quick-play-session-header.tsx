"use client";

import { ArrowLeft, Puzzle } from "lucide-react";

type QuickPlaySessionHeaderProps = {
  puzzleLabel: string;
  onLeave?: () => void;
  showDailyReset: boolean;
  dailyResetInText: string;
  dailySetCountdown: string;
  totalPositions: number;
  currentIndex: number;
  sparringPointsLabel?: string | null;
  sparringPointsValue?: number | null;
};

export function QuickPlaySessionHeader(props: QuickPlaySessionHeaderProps) {
  const showSparringPoints =
    typeof props.sparringPointsValue === "number" && Number.isFinite(props.sparringPointsValue);

  return (
    <div className="mb-3 flex flex-col gap-2 text-xs text-white/70 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-col">
        <span className="inline-flex flex-wrap items-center gap-2 font-medium text-white/85">
          <span className="inline-flex items-center gap-2">
            {props.onLeave ? (
              <button type="button" aria-label="Leave session" title="Leave session" onClick={props.onLeave}
                className="-my-2 -ml-2 inline-flex h-10 w-10 items-center justify-center rounded-full text-[#e8bd88] hover:bg-white/5">
                <ArrowLeft size={17} aria-hidden />
              </button>
            ) : <Puzzle aria-hidden="true" className="h-3.5 w-3.5 text-club-400" />}
            {props.puzzleLabel}
          </span>
          {showSparringPoints ? (
            <span
              key={props.sparringPointsValue}
              className="inline-flex items-center text-[11px] font-semibold text-[#e8bd88]"
            >
              {props.sparringPointsLabel ?? "Sparring"} +{props.sparringPointsValue}
            </span>
          ) : null}
        </span>
        {props.showDailyReset ? (
          <span className="text-[11px] text-white/55">
            {props.dailyResetInText} {props.dailySetCountdown} UTC
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 w-full items-center gap-1.5 md:w-auto">
        {Array.from({ length: props.totalPositions }, (_, step) => (
          <span
            key={`step-${step}`}
            data-completed={step <= props.currentIndex ? "true" : "false"}
            className={`h-1.5 flex-1 rounded-full md:w-8 md:flex-none ${
              step <= props.currentIndex ? "bg-white/70" : "bg-white/10"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
