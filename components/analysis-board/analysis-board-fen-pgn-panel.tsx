"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";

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
  importControls?: React.ReactNode;
  actions?: React.ReactNode;
  labels: AnalysisBoardFenPgnLabels;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onResetBoard: () => void;
  onOpenCurrentAnnotation: () => void;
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

export function AnalysisBoardFenPgnPanel({
  importControls,
  actions,
  labels,
  collapsed,
  onToggleCollapsed,
  onResetBoard,
  onOpenCurrentAnnotation,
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
  const [copy, setCopy] = useState("");
  return (
    <div>
      <div className="studyToolbar flex items-center justify-between">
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
          {actions}
        </div>
        <button
          type="button"
          onClick={onToggleCollapsed}
          className={analysisIconButtonClass}
          title={collapsed ? labels.showFenAndPgn : labels.hideFenAndPgn}
          aria-label={collapsed ? labels.showFenAndPgn : labels.hideFenAndPgn}
        >
          FEN / PGN
        </button>
      </div>

      {!collapsed && (
        <div className="mt-4 space-y-4">
          {importControls}
          <div>
            <label className="mb-2 block text-xs text-white/70">
              {labels.fen}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                aria-label={labels.fen}
                onFocus={(event) => event.currentTarget.select()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onApplyFen();
                }}
                value={fenInput}
                onChange={(event) => onFenInputChange(event.target.value)}
                className={`${analysisInputClass} flex-1`}
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(fenInput);
                    setCopy(fenInput);
                  } catch {
                    setCopy("error");
                  }
                }}
                disabled={!fenInput.trim()}
                className={analysisControlButtonClass}
              >
                {copy === "error"
                  ? "Copy failed"
                  : copy && copy === fenInput
                    ? labels.copied
                    : "Copy FEN"}
              </button>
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
              aria-label={labels.pgn}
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
              <button
                type="button"
                disabled={!pgnInput.trim()}
                className={analysisControlButtonClass}
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(
                    new Blob([pgnInput], { type: "application/x-chess-pgn" }),
                  );
                  link.download = "yourline.pgn";
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                }}
              >
                <Download className="inline mr-1" size={14} />
                Download PGN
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
