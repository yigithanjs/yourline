"use client";

import { Puzzle } from "lucide-react";

type QuickPlaySessionHeaderProps = {
  puzzleLabel: string;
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
            <Puzzle aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
            {props.puzzleLabel}
          </span>
          {showSparringPoints ? (
            <span
              key={props.sparringPointsValue}
              className={`inline-flex items-center rounded-full border border-emerald-300/25 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-black text-emerald-100 ${
                (props.sparringPointsValue ?? 0) > 0
                  ? "animate-[sparringPointPulse_520ms_ease-out]"
                  : ""
              }`}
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
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes sparringPointPulse {
              0% { transform: scale(0.92); box-shadow: 0 0 0 rgba(16,185,129,0); }
              35% { transform: scale(1.08); box-shadow: 0 0 18px rgba(16,185,129,0.36); }
              100% { transform: scale(1); box-shadow: 0 0 0 rgba(16,185,129,0); }
            }
          `,
        }}
      />
    </div>
  );
}
