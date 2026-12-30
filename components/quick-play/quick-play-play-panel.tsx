"use client";

import "@/components/train/match-sparring.css";
import { Check, Lightbulb, RotateCcw } from "lucide-react";

import type { QuickPlayPromptSegment } from "@/lib/quick-play-copy";

type QuickPlayPlayPanelMoveRow = {
  moveNumber: number;
  white?: string;
  black?: string;
};

type QuickPlayPlayPanelProps = {
  line?: { side: "white" | "black"; count: number; label:string };
  playPromptSegments: QuickPlayPromptSegment[];
  showPreparingReview: boolean;
  preparingReviewText: string;
  enginePendingMove: boolean;
  stockfishThinkingText: string;
  movesText: string;
  moveRows: QuickPlayPlayPanelMoveRow[];
  allowEarlyStop: boolean;
  onEndLineEarly: () => void;
  endLineEarlyDisabled: boolean;
  finishNowText: string;
  onReset: () => void;
  resetDisabled: boolean;
  resetPositionText: string;
  resetsRemaining: number;
  statusMessage?: string | null;
  statusTone?: "error" | "info";
};

export function QuickPlayPlayPanel(props: QuickPlayPlayPanelProps) {
  if (props.line) {
    const { side, count, label } = props.line;
    return (
      <div className="matchLine">
        <small>
          {side} · {label}
        </small>
        <h2>Your line</h2>
        <div className="rsMoves">
          {props.moveRows.map((row, i) => (
            <b key={row.moveNumber} className={i === count ? "active" : ""}>
              {row[side] === "?" ? "" : row[side]}
            </b>
          ))}
        </div>
        <div role="status">
          {props.showPreparingReview
            ? props.preparingReviewText
            : props.enginePendingMove
              ? "Waiting for a reply…"
              : "Your turn"}
        </div>
        <div className="flex flex-wrap gap-5 mt-8">
          <button disabled={props.resetDisabled} onClick={props.onReset}>
            <RotateCcw size={15} />
            {props.resetPositionText} ({props.resetsRemaining})
          </button>
          {props.allowEarlyStop && (
            <button
              disabled={props.endLineEarlyDisabled}
              onClick={props.onEndLineEarly}
            >
              {props.finishNowText}
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="pb-5">
        <div className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-club-400">
          <Lightbulb aria-hidden="true" className="h-4 w-4" />
          <span>Play your way through the game</span>
        </div>
        <p className="text-lg font-semibold leading-snug text-white md:text-xl">
          {props.playPromptSegments.map((segment, index) => (
            <span
              key={`prompt-segment-${index}`}
              className={
                segment.tone === "player"
                  ? "text-[#f4dfb7]"
                  : segment.tone === "opponent"
                    ? "text-[#dcb36d]"
                    : undefined
              }
            >
              {segment.text}
            </span>
          ))}
        </p>
      </div>
      <div className="mb-5 border-t border-white/10" />
      <div className="mb-5">
        {props.statusMessage ? (
          <div
            className={`rounded-md border px-2 py-2 text-[11px] ${
              props.statusTone === "error"
                ? "border-red-300/25 bg-red-500/10 text-red-100"
                : "border-white/15 bg-white/[0.04] text-white/75"
            }`}
          >
            {props.statusMessage}
          </div>
        ) : props.showPreparingReview ? (
          <div className="rounded-md border border-white/15 bg-white/[0.04] px-2 py-2">
            <div className="flex items-center gap-2 text-[11px] text-white/70">
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 animate-spin items-center justify-center rounded-full border border-club-300/45 text-club-200"
              >
                {"\u265F"}
              </span>
              <span>{props.preparingReviewText}</span>
            </div>
          </div>
        ) : props.enginePendingMove ? (
          <div className="flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-2 py-2 text-[11px] text-white/75">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/80" />
            {props.stockfishThinkingText}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-md border border-club-300/20 bg-club-400/[0.06] px-2 py-2 text-[11px] text-club-100/85">
            <span className="h-1.5 w-1.5 rounded-full bg-club-300" />
            Your turn
          </div>
        )}
      </div>
      <div className="mb-5 text-sm font-medium uppercase tracking-[0.08em] text-white/60">
        {props.movesText}
      </div>
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto pr-1 text-base">
        {props.moveRows.map((row) => (
          <div
            key={row.moveNumber}
            data-quick-play-move-row={row.moveNumber}
            className="grid grid-cols-[32px_minmax(0,1fr)_minmax(0,1fr)] gap-3"
          >
            <span className="text-white/40">{row.moveNumber}</span>
            <span className="min-w-0 truncate">
              {row.white ?? (row.black ? "..." : "?")}
            </span>
            <span className="min-w-0 truncate text-white/60">
              {row.black ?? "?"}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-2 min-[370px]:grid-cols-2">
        {props.allowEarlyStop && (
          <button
            type="button"
            onClick={props.onEndLineEarly}
            disabled={props.endLineEarlyDisabled}
            className={`inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-md border px-4 py-3 text-sm font-medium transition-colors ${
              props.endLineEarlyDisabled
                ? "cursor-not-allowed border-club-300/15 bg-club-500/30 text-white/55"
                : "border-club-300/20 bg-club-600 text-white shadow-none hover:bg-club-500"
            }`}
          >
            <Check aria-hidden="true" className="h-4 w-4" />
            {props.finishNowText}
          </button>
        )}
        <button
          type="button"
          onClick={props.onReset}
          disabled={props.resetDisabled}
          className={`relative inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-md border px-4 py-3 text-sm font-medium text-white transition-colors ${
            props.resetDisabled
              ? "cursor-not-allowed border-white/10 bg-transparent opacity-55"
              : "border-white/15 bg-transparent hover:bg-white/[0.04]"
          }`}
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          {props.resetPositionText}
          <span className="absolute -top-2.5 -right-2.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-white/20 bg-[#262626] px-1 text-[10px] font-semibold text-white">
            {props.resetsRemaining}
          </span>
        </button>
      </div>
    </div>
  );
}
