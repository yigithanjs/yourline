"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";

import {
  STOCKFISH_ENGINE_LABEL,
  STOCKFISH_NETWORK_LABEL,
  STOCKFISH_PANEL_LINE_COUNT,
} from "@/lib/stockfish-insight";
import { RapidCalcDots } from "@/components/chess/rapid-calc-dots";

type StockfishInsightDisplayLine = {
  multipv: number;
  evalText: string;
  pvText: string;
};

type StockfishInsightPanelProps = {
  enabled: boolean;
  onToggle: () => void;
  toggleTitle: string;
  loading: boolean;
  loadingLabel: string;
  evalText: string;
  depthLabel: string | null;
  canGoDeeper: boolean;
  onGoDeeper: () => void;
  goDeeperTitle: string;
  goDeeperAria: string;
  lines: StockfishInsightDisplayLine[];
  lineCount?: number;
  onLineCount?: (value: number) => void;
  showLineText: boolean;
  engineLabel?: string;
  networkLabel?: string;
  preserveEvalWhileLoading?: boolean;
};

function evalToneClass(evalText: string, enabled: boolean) {
  if (!enabled || !evalText.trim() || evalText === "--" || evalText === "-")
    return "text-white/72";
  if (evalText.startsWith("-")) return "text-orange-100";
  return "text-emerald-100";
}

export function StockfishInsightPanel({
  enabled,
  onToggle,
  toggleTitle,
  loading,
  loadingLabel,
  evalText,
  depthLabel,
  canGoDeeper,
  onGoDeeper,
  goDeeperTitle,
  goDeeperAria,
  lines,
  onLineCount,
  lineCount = STOCKFISH_PANEL_LINE_COUNT,
  showLineText,
  engineLabel = STOCKFISH_ENGINE_LABEL,
  networkLabel = STOCKFISH_NETWORK_LABEL,
  preserveEvalWhileLoading = true,
}: StockfishInsightPanelProps) {
  const displayLineCount = Math.max(
    1,
    Math.min(STOCKFISH_PANEL_LINE_COUNT, Math.trunc(lineCount)),
  );
  const displayLines = lines.slice(0, displayLineCount);
  const [expandedRows, setExpandedRows] = useState<Set<number>>(
    () => new Set(onLineCount ? [] : [0]),
  );
  const lastStableEvalRef = useRef("");

  useEffect(() => {
    if (!enabled) {
      lastStableEvalRef.current = "";
      return;
    }
    if (evalText.trim() && evalText !== "--") {
      lastStableEvalRef.current = evalText;
    }
  }, [enabled, evalText]);

  const displayEvalText = enabled
    ? evalText !== "--"
      ? evalText
      : loading
        ? preserveEvalWhileLoading
          ? lastStableEvalRef.current
          : ""
        : "--"
    : "";
  const depthText = enabled
    ? (depthLabel?.replace(/^d/i, "Depth ") ?? "Depth --")
    : "Depth --";

  return (
    <div className="stockPanel shrink-0 space-y-1.5">
      <div className="grid grid-cols-[auto_6.4rem_minmax(0,1fr)_2.25rem] items-start gap-3 max-[359px]:grid-cols-[auto_5.6rem_minmax(0,1fr)_1.9rem] max-[359px]:gap-2">
        <button
          type="button"
          onClick={onToggle}
          className={`relative mt-1 inline-flex h-7 w-12 shrink-0 rounded-full border transition-colors ${
            enabled
              ? "border-emerald-300/45 bg-emerald-500/25"
              : "border-white/12 bg-white/[0.06]"
          }`}
          title={toggleTitle}
          aria-label={toggleTitle}
          aria-pressed={enabled}
        >
          <span
            className={`absolute top-1 h-5 w-5 rounded-full border transition-all ${
              enabled
                ? "left-[1.45rem] border-emerald-200/60 bg-emerald-100"
                : "left-0.5 border-white/20 bg-white/80"
            }`}
          />
        </button>

        <div className="relative flex h-12 min-w-0 items-start">
          <span className="invisible text-[2rem] font-semibold leading-none tabular-nums">
            +0.0
          </span>
          <span
            className={`absolute left-0 top-0 text-[2rem] font-semibold leading-none tabular-nums ${evalToneClass(displayEvalText, enabled)}`}
          >
            {displayEvalText || "\u00A0"}
          </span>
          {enabled && loading && !displayEvalText ? (
            <span
              className="absolute left-0 top-0 flex h-8 items-center text-cyan-100/80"
              title={loadingLabel}
              aria-label={loadingLabel}
            >
              <RapidCalcDots />
            </span>
          ) : null}
        </div>

        <div className="min-w-0 overflow-hidden pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/62 max-[359px]:text-[8px] max-[359px]:tracking-[0.08em]">
          <div className="truncate whitespace-nowrap">{engineLabel}</div>
          {!onLineCount && networkLabel ? (
            <div className="mt-0.5 truncate whitespace-nowrap text-[8px] tracking-[0.1em] text-white/48">
              {networkLabel}
            </div>
          ) : null}
          <div className="mt-0.5 whitespace-nowrap text-white/52">
            {depthText.toUpperCase()}
          </div>
        </div>

        {onLineCount && (
          <div className="engineLines" role="group" aria-label="Engine lines">
            {[1, 2, 3].map((n) => (
              <button
                type="button"
                key={n}
                disabled={!enabled}
                aria-label={n + (n === 1 ? " engine line" : " engine lines")}
                title={n + (n === 1 ? " engine line" : " engine lines")}
                aria-pressed={displayLineCount === n}
                onClick={() => onLineCount(n)}
              >
                {n}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={onGoDeeper}
          disabled={!enabled || !canGoDeeper}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-white/85 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45 max-[359px]:h-7 max-[359px]:w-7 max-[359px]:rounded-md"
          title={goDeeperTitle}
          aria-label={goDeeperAria}
        >
          <Plus className="h-4 w-4 max-[359px]:h-3.5 max-[359px]:w-3.5" />
        </button>
      </div>

      {enabled ? (
        <div
          className="engineVariations max-h-[10.5rem] overflow-y-auto"
          aria-busy={loading}
          style={
            onLineCount
              ? {
                  height:
                    displayLineCount * 30 +
                    [...expandedRows].filter(
                      (index) => index < displayLineCount,
                    ).length *
                      60,
                }
              : undefined
          }
        >
          {displayLines.length > 0
            ? displayLines.map((line, index) => {
                const isExpanded = expandedRows.has(index);
                return (
                  <button
                    key={`stockfish-line-${index}-${line.multipv}`}
                    type="button"
                    onClick={() =>
                      setExpandedRows((current) => {
                        const next = new Set(current);
                        if (next.has(index)) {
                          next.delete(index);
                        } else {
                          next.add(index);
                        }
                        return next;
                      })
                    }
                    className="grid min-h-[2.5rem] w-full grid-cols-[4.9rem_minmax(0,1fr)_1rem] items-start gap-2 border-b border-white/8 bg-white/[0.025] px-3 py-2 text-left text-white/88 transition hover:bg-white/[0.045]"
                    aria-expanded={isExpanded}
                  >
                    <span className="pt-0.5 text-[1.15rem] font-medium tabular-nums text-white/92">
                      {showLineText ? (
                        line.evalText
                      ) : (
                        <span className="invisible inline-block">+0.0</span>
                      )}
                    </span>
                    <span
                      className={`min-w-0 text-[13px] leading-5 text-white/78 ${
                        isExpanded
                          ? "whitespace-normal break-words"
                          : "truncate"
                      }`}
                    >
                      {showLineText ? (
                        line.pvText
                      ) : (
                        <span className="block h-5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="flex justify-end pt-1 text-white/36">
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                      />
                    </span>
                  </button>
                );
              })
            : Array.from({ length: displayLineCount }, (_, index) => (
                <div
                  key={`stockfish-skeleton-${index}`}
                  className="grid min-h-[2.5rem] w-full grid-cols-[4.9rem_minmax(0,1fr)_1rem] items-start gap-2 border-b border-white/8 bg-white/[0.025] px-3 py-2"
                  aria-hidden="true"
                >
                  <span className="invisible pt-0.5 text-[1.15rem] font-medium tabular-nums">
                    +0.0
                  </span>
                  <span className="block h-5" />
                  <span />
                </div>
              ))}
        </div>
      ) : null}
    </div>
  );
}
