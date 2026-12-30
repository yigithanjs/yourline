"use client";

import { Check, Copy } from "lucide-react";

const analysisControlButtonClass =
  "rounded-md border border-white/15 bg-transparent px-3 py-2 text-xs font-medium text-white/85 transition-colors hover:bg-white/[0.04] hover:text-white disabled:cursor-default disabled:opacity-50";
const analysisIconButtonClass =
  "inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-transparent text-white/80 transition-colors hover:bg-white/[0.04] hover:text-white";
const analysisInputClass =
  "rounded-md border border-white/10 bg-club-inset px-3 py-2 text-sm text-club-50 outline-none placeholder:text-white/28 focus:border-club-400/70";

export type AnalysisBoardFenPgnLabels = {
  reset: string;
  addOrEditAnnotation: string;
  goToMoveFirst: string;
  editAnnotation: string;
  addAnnotation: string;
  saveAnalysis: string;
  showFenAndPgn: string;
  hideFenAndPgn: string;
  fen: string;
  pgn: string;
  applyFen: string;
  applyPgn: string;
  copyPgn: string;
  copied: string;
  pgnImportHint: string;
  loadingSavedAnalysis: string;
};

type AnalysisBoardFenPgnPanelProps = {
  labels: AnalysisBoardFenPgnLabels;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onResetBoard: () => void;
  onOpenCurrentAnnotation: () => void;
  onSaveAnalysis: () => void;
  canAnnotateCurrentMove: boolean;
  hasCurrentAnnotation: boolean;
  fenInput: string;
  onFenInputChange: (value: string) => void;
  onApplyFen: () => void;
  pgnInput: string;
  onPgnInputChange: (value: string) => void;
  onApplyPgn: () => void;
  onCopyPgn: () => void;
  pgnCopyStatus: "idle" | "copied" | "error";
  pgnImportWarning: string | null;
  errorMessage: string | null;
  loadingSnapshot: boolean;
};

function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="3.3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-6 10-6c2.4 0 4.4.8 6 1.9" />
      <path d="M22 12s-3.5 6-10 6c-2.4 0-4.4-.8-6-1.9" />
      <path d="M4 4l16 16" />
      <path d="M9.7 9.7a3.3 3.3 0 0 0 4.6 4.6" />
    </svg>
  );
}

export function AnalysisBoardFenPgnPanel({
  labels,
  collapsed,
  onToggleCollapsed,
  onResetBoard,
  onOpenCurrentAnnotation,
  onSaveAnalysis,
  canAnnotateCurrentMove,
  hasCurrentAnnotation,
  fenInput,
  onFenInputChange,
  onApplyFen,
  pgnInput,
  onPgnInputChange,
  onApplyPgn,
  onCopyPgn,
  pgnCopyStatus,
  pgnImportWarning,
  errorMessage,
  loadingSnapshot,
}: AnalysisBoardFenPgnPanelProps) {
  return (
    <div>
      <div className="my-2 flex items-center justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetBoard}
            className={analysisControlButtonClass}
          >
            {labels.reset}
          </button>
          <button
            type="button"
            onClick={onOpenCurrentAnnotation}
            className={analysisControlButtonClass}
            disabled={!canAnnotateCurrentMove}
            title={
              canAnnotateCurrentMove
                ? labels.addOrEditAnnotation
                : labels.goToMoveFirst
            }
          >
            {hasCurrentAnnotation
              ? labels.editAnnotation
              : labels.addAnnotation}
          </button>
          <button
            type="button"
            onClick={onSaveAnalysis}
            className={analysisControlButtonClass}
          >
            {labels.saveAnalysis}
          </button>
        </div>
        <button
          type="button"
          onClick={onToggleCollapsed}
          className={analysisIconButtonClass}
          title={collapsed ? labels.showFenAndPgn : labels.hideFenAndPgn}
          aria-label={collapsed ? labels.showFenAndPgn : labels.hideFenAndPgn}
        >
          {collapsed ? <EyeIcon /> : <EyeOffIcon />}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-8 space-y-4">
          <div>
            <label className="mb-2 block text-xs text-white/70">
              {labels.fen}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={fenInput}
                onChange={(event) => onFenInputChange(event.target.value)}
                className={`${analysisInputClass} flex-1`}
              />
              <button
                type="button"
                onClick={onApplyFen}
                className={analysisControlButtonClass}
              >
                {labels.applyFen}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs text-white/70">
              {labels.pgn}
            </label>
            <textarea
              value={pgnInput}
              onChange={(event) => onPgnInputChange(event.target.value)}
              className={`${analysisInputClass} min-h-[150px] w-full resize-y font-mono leading-6`}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onApplyPgn}
                className={analysisControlButtonClass}
              >
                {labels.applyPgn}
              </button>
              <button
                type="button"
                onClick={onCopyPgn}
                className={`${analysisControlButtonClass} inline-flex items-center gap-1.5`}
                aria-label={labels.copyPgn}
                title={labels.copyPgn}
              >
                {pgnCopyStatus === "copied" ? (
                  <Check size={14} />
                ) : (
                  <Copy size={14} />
                )}
                <span>{labels.copyPgn}</span>
              </button>
              {pgnCopyStatus === "copied" && (
                <span className="text-[11px] text-club-200/85">
                  {labels.copied}
                </span>
              )}
              <span className="text-[11px] text-white/55">
                {labels.pgnImportHint}
              </span>
            </div>
          </div>

          {pgnImportWarning && (
            <div className="rounded-md border border-amber-300/45 bg-amber-500/12 px-3 py-2 text-xs text-amber-100/95">
              {pgnImportWarning}
            </div>
          )}
          {errorMessage && (
            <div className="rounded-md border border-red-300/35 bg-red-500/10 px-3 py-2 text-xs text-red-200/90">
              {errorMessage}
            </div>
          )}
          {loadingSnapshot && (
            <div className="rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/70">
              {labels.loadingSavedAnalysis}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
