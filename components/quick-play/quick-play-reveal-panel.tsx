"use client";

import type { ReactNode } from "react";

import { StockfishInsightPanel } from "@/components/chess/stockfish-insight-panel";

type StockfishInsightDisplayLine = {
  multipv: number;
  evalText: string;
  pvText: string;
};

type QuickPlayRevealPanelProps = {
  exploreMasterText: string;
  analysisLens: "stockfish" | "maia";
  onToggleAnalysisLens: () => void;
  analysisLensToggleText: string;
  analysisLensToggleTitle: string;
  analysisEnabled: boolean;
  onToggleAnalysis: () => void;
  analysisToggleTitle: string;
  analysisIsLoading: boolean;
  stockfishLoadingText: string;
  analysisEvalText: string;
  analysisDepthLabel: string | null;
  canGoDeeperNow: boolean;
  onGoDeeper: () => void;
  goDeeperTitle: string;
  goDeeperAria: string;
  analysisDisplayLines: StockfishInsightDisplayLine[];
  analysisLineCount: number;
  analysisShowLineText: boolean;
  branchMode: boolean;
  onReturnToGameLine: () => void;
  returnToOriginalGameText: string;
  fullGameError: string | null;
  revealContextLoading: boolean;
  hasFullGameRows: boolean;
  loadingShortText: string;
  fullGameUnavailableText: string;
  maiaPanel?: ReactNode;
  children?: ReactNode;
  showAnalysisLensToggle?: boolean;
  showControlsWithoutNotation?: boolean;
  engineLabel?: string;
  networkLabel?: string;
  preserveEvalWhileLoading?: boolean;
};

export function QuickPlayRevealPanel(props: QuickPlayRevealPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="space-y-2">
          <p className="text-sm">{props.exploreMasterText}</p>
        </div>
        {props.showAnalysisLensToggle !== false ? (
          <button
            type="button"
            onClick={props.onToggleAnalysisLens}
            className="inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md border border-white/12 bg-white/[0.04] px-2 text-[11px] font-black uppercase tracking-wide text-white/82 transition hover:bg-white/[0.08] hover:text-white"
            title={props.analysisLensToggleTitle}
            aria-label={props.analysisLensToggleTitle}
          >
            {props.analysisLensToggleText}
          </button>
        ) : null}
      </div>

      <div className="mb-4 shrink-0">
        {props.analysisLens === "maia" && props.maiaPanel ? (
          props.maiaPanel
        ) : (
          <StockfishInsightPanel
            enabled={props.analysisEnabled}
            onToggle={props.onToggleAnalysis}
            toggleTitle={props.analysisToggleTitle}
            loading={props.analysisIsLoading}
            loadingLabel={props.stockfishLoadingText}
            evalText={props.analysisEvalText}
            depthLabel={props.analysisDepthLabel}
            canGoDeeper={props.canGoDeeperNow}
            onGoDeeper={props.onGoDeeper}
            goDeeperTitle={props.goDeeperTitle}
            goDeeperAria={props.goDeeperAria}
            lines={props.analysisDisplayLines}
            lineCount={props.analysisLineCount}
            showLineText={props.analysisShowLineText}
            engineLabel={props.engineLabel}
            networkLabel={props.networkLabel}
            preserveEvalWhileLoading={props.preserveEvalWhileLoading}
          />
        )}
      </div>

      {props.branchMode && (
        <div className="mb-4">
          <button
            type="button"
            onClick={props.onReturnToGameLine}
            className="rounded-md border border-white/10 px-2 py-1 text-[11px] hover:bg-white/5"
          >
            {props.returnToOriginalGameText}
          </button>
        </div>
      )}

      {props.fullGameError && <div className="mb-3 text-xs text-white/40">{props.fullGameError}</div>}
      {!props.fullGameError && props.revealContextLoading && !props.hasFullGameRows && (
        <div className="mb-3 text-xs text-white/40">{props.loadingShortText}</div>
      )}
      {!props.fullGameError && !props.revealContextLoading && !props.hasFullGameRows && (
        <div className="mb-3 text-xs text-white/40">{props.fullGameUnavailableText}</div>
      )}
      {props.hasFullGameRows || props.showControlsWithoutNotation ? props.children : null}
    </div>
  );
}
