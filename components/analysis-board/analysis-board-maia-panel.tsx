"use client";

import { ArrowUpRight, RefreshCw, ChevronDown, Users } from "lucide-react";

const analysisIconButtonClass =
  "inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-transparent text-white/75 transition-colors hover:bg-white/[0.04] hover:text-white disabled:cursor-default disabled:opacity-45";

export type AnalysisBoardMaiaMove = {
  uci: string;
  san: string;
  probability: number;
};

export type AnalysisBoardMaiaPanelLabels = {
  maiaPrediction: string;
  maiaPredictionSubtitle: string;
  maiaRating: string;
  maiaInstallRequired: string;
  maiaInstall: string;
  maiaInstalling: string;
  maiaLoading: string;
  maiaOpeningUnavailable: string;
  maiaNoMoves: string;
  maiaUnavailable: string;
  maiaRefresh: string;
  maiaPromote: string;
  maiaRestore: string;
};

type AnalysisBoardMaiaPanelProps = {
  labels: AnalysisBoardMaiaPanelLabels;
  rating: number;
  ratingOptions: number[];
  onRatingChange: (rating: number) => void;
  moves: AnalysisBoardMaiaMove[];
  status:
    | "idle"
    | "checking"
    | "install_required"
    | "installing"
    | "loading"
    | "ready"
    | "opening_unavailable"
    | "error";
  installProgressLabel: string | null;
  errorMessage: string | null;
  installAvailable?: boolean;
  onInstall: () => void;
  onRefresh: () => void;
  onTogglePlacement?: () => void;
  compact?: boolean;
  promoted?: boolean;
};

export function ratingLabel(value: number) {
  return value === 2000
    ? "2000+"
    : value === 1000
      ? "<1100"
      : value + "–" + (value + 99);
}

function formatProbability(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}

export function AnalysisBoardMaiaPanel({
  labels,
  rating,
  ratingOptions,
  onRatingChange,
  moves,
  status,
  installProgressLabel,
  errorMessage,
  installAvailable = true,
  onInstall,
  onRefresh,
  onTogglePlacement,
  promoted,
  compact,
}: AnalysisBoardMaiaPanelProps) {
  const loading = status === "checking" || status === "loading";
  const installing = status === "installing";
  const needsInstall = status === "install_required";
  const openingUnavailable = status === "opening_unavailable";

  if (compact) {
    const top = status === "ready" ? moves[0] : null;
    return (
      <details className="maiaStrip" open={promoted || undefined}>
        <summary title={labels.maiaPredictionSubtitle}>
          <Users size={15} />
          <strong>Maia</strong>
          <span>{ratingLabel(rating)}</span>
          <span className="maiaPeek">
            {openingUnavailable
              ? labels.maiaOpeningUnavailable
              : top
                ? top.san + "  " + formatProbability(top.probability)
                : installing
                  ? labels.maiaInstalling
                  : needsInstall
                    ? labels.maiaInstall
                    : loading
                      ? labels.maiaLoading
                      : null}
          </span>
          <ChevronDown size={15} />
        </summary>
        <div className="maiaContent">
          <div className="maiaCaption">
            {labels.maiaPredictionSubtitle}
            <a className="underline" href="https://github.com/yigithanjs/yourline/blob/main/docs/maia3.md" rel="noreferrer" target="_blank">Source</a>
            {!openingUnavailable && !needsInstall && !installing && (
              <button
                type="button"
                disabled={loading}
                onClick={onRefresh}
                aria-label={labels.maiaRefresh}
                title={labels.maiaRefresh}
              >
                <RefreshCw size={14} />
              </button>
            )}
            {onTogglePlacement && (
              <button
                type="button"
                onClick={onTogglePlacement}
                title={promoted ? labels.maiaRestore : labels.maiaPromote}
                aria-label={promoted ? labels.maiaRestore : labels.maiaPromote}
              >
                <ArrowUpRight
                  size={16}
                  className={promoted ? "rotate-180" : ""}
                />
              </button>
            )}
          </div>
          {needsInstall &&
            (installAvailable ? (
              <button className="installMaia" type="button" onClick={onInstall}>
                {labels.maiaInstall}
              </button>
            ) : (
              labels.maiaUnavailable
            ))}
          {installing && (installProgressLabel ?? labels.maiaInstalling)}
          {status === "error" && (errorMessage ?? labels.maiaUnavailable)}
          {status === "ready" &&
            (!moves.length
              ? labels.maiaNoMoves
              : moves.map((move) => (
                  <div className="maiaMove" key={move.uci}>
                    <b>{move.san}</b>
                    <span>
                      <i
                        style={{ width: formatProbability(move.probability) }}
                      />
                    </span>
                    {formatProbability(move.probability)}
                  </div>
                )))}
        </div>
      </details>
    );
  }

  return (
    <div className="rounded-lg border border-white/10 bg-black/15 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold tracking-wide text-white/80">
            {labels.maiaPrediction}
          </div>
          <div className="mt-1 text-[11px] text-white/50">
            {labels.maiaPredictionSubtitle}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onTogglePlacement ? (
            <button
              type="button"
              onClick={onTogglePlacement}
              className={analysisIconButtonClass}
              aria-label={promoted ? labels.maiaRestore : labels.maiaPromote}
              title={promoted ? labels.maiaRestore : labels.maiaPromote}
            >
              <ArrowUpRight
                className={`h-3.5 w-3.5 transition-transform ${
                  promoted ? "rotate-180" : ""
                }`}
              />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={
              loading || installing || needsInstall || openingUnavailable
            }
            className={analysisIconButtonClass}
            aria-label={labels.maiaRefresh}
            title={labels.maiaRefresh}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <label
          className="text-[11px] text-white/60"
          htmlFor="analysis-board-maia-rating"
        >
          {labels.maiaRating}
        </label>
        <input
          type="range"
          className="maiaRange"
          id="analysis-board-maia-rating"
          min={0}
          max={ratingOptions.length - 1}
          step={1}
          value={ratingOptions.indexOf(rating)}
          aria-valuetext={ratingLabel(rating)}
          onChange={(event) =>
            onRatingChange(ratingOptions[Number(event.target.value)])
          }
        />
        <span className="ratingValue">{ratingLabel(rating)}</span>
      </div>

      {needsInstall ? (
        <div
          className={`mt-4 rounded-md border p-3 ${
            installAvailable
              ? "border-amber-300/25 bg-amber-500/10"
              : "border-white/10 bg-black/20"
          }`}
        >
          <div
            className={`text-xs leading-5 ${
              installAvailable ? "text-amber-50/85" : "text-white/60"
            }`}
          >
            {installAvailable
              ? labels.maiaInstallRequired
              : labels.maiaUnavailable}
          </div>
          {installAvailable ? (
            <button
              type="button"
              onClick={onInstall}
              className="mt-3 rounded-md border border-amber-200/35 bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-50 hover:bg-amber-300/22"
            >
              {labels.maiaInstall}
            </button>
          ) : null}
        </div>
      ) : null}

      {installing ? (
        <div className="mt-4 rounded-md border border-club-300/25 bg-club-500/10 p-3 text-xs leading-5 text-club-50/85">
          {installProgressLabel ?? labels.maiaInstalling}
        </div>
      ) : null}

      {loading ? (
        <div className="mt-4 text-xs text-white/55">{labels.maiaLoading}</div>
      ) : null}

      {openingUnavailable ? (
        <div className="mt-4 rounded-md border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white/60">
          {labels.maiaOpeningUnavailable}
        </div>
      ) : null}

      {status === "error" ? (
        <div className="mt-4 rounded-md border border-red-300/25 bg-red-500/10 p-3 text-xs leading-5 text-red-100/85">
          {errorMessage ?? labels.maiaUnavailable}
        </div>
      ) : null}

      {status === "ready" ? (
        moves.length > 0 ? (
          <div className="mt-4 space-y-2">
            {moves.map((move, index) => (
              <div
                key={`${move.uci}-${index}`}
                className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2"
              >
                <div className="text-[11px] font-semibold text-white/45">
                  {index + 1}
                </div>
                <div>
                  <div className="text-sm font-semibold text-white/90">
                    {move.san}
                  </div>
                  <div className="text-[11px] text-white/40">{move.uci}</div>
                </div>
                <div className="text-sm font-bold text-club-100">
                  {formatProbability(move.probability)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 text-xs text-white/55">{labels.maiaNoMoves}</div>
        )
      ) : null}
    </div>
  );
}
