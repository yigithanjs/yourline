import {
  BLUNDER_WIN_DROP,
  computeLichessGameAccuracyByColor,
  computeMoveAccuracy,
  INACCURACY_WIN_DROP,
  MISTAKE_WIN_DROP,
} from "@/lib/quick-play-feedback";
import type {
  ComputerReviewEntry,
  ComputerReviewLabel,
} from "@/lib/analysis-board-storage";
import { turnFromFen } from "@/lib/eval-orientation";

import type { AnalysisBoardMove } from "@/lib/analysis-board-notation";

export type AnalysisBoardSideReviewSummary = {
  total: number;
  best: number;
  good: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
  accuracyPercent: number;
  averageCpLoss: number;
};

export type AnalysisBoardReviewSummaryBySide = {
  white: AnalysisBoardSideReviewSummary;
  black: AnalysisBoardSideReviewSummary;
  total: number;
};

function moveToUci(move: AnalysisBoardMove): string {
  const promotion = move.promotion ? move.promotion.toLowerCase() : "";
  return `${move.from}${move.to}${promotion}`.toLowerCase();
}

function moveNumberFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const parsed = Number(parts[5] ?? "1");
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.floor(parsed);
}

function advanceNotationContext(
  turn: "w" | "b",
  moveNumber: number,
): { turn: "w" | "b"; moveNumber: number } {
  if (turn === "w") {
    return { turn: "b", moveNumber };
  }
  return { turn: "w", moveNumber: moveNumber + 1 };
}

function contextAtPly(rootFen: string, ply: number) {
  let turn = turnFromFen(rootFen);
  let moveNumber = moveNumberFromFen(rootFen);
  for (let i = 0; i < ply; i += 1) {
    const next = advanceNotationContext(turn, moveNumber);
    turn = next.turn;
    moveNumber = next.moveNumber;
  }
  return { turn, moveNumber };
}

function plyPrefix(rootFen: string, ply: number): string {
  const { turn, moveNumber } = contextAtPly(rootFen, Math.max(0, ply - 1));
  return turn === "w" ? `${moveNumber}.` : `${moveNumber}...`;
}

function emptySideReviewSummary(): AnalysisBoardSideReviewSummary {
  return {
    total: 0,
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    accuracyPercent: 0,
    averageCpLoss: 0,
  };
}

export function classifyAnalysisBoardComputerReviewLabel(params: {
  isBest: boolean;
  winDrop: number;
}): ComputerReviewLabel {
  if (params.winDrop >= BLUNDER_WIN_DROP) return "blunder";
  if (params.winDrop >= MISTAKE_WIN_DROP) return "mistake";
  if (params.winDrop >= INACCURACY_WIN_DROP) return "inaccuracy";
  if (params.isBest) return "best";
  return "good";
}

export function notationSeverityClass(
  label: ComputerReviewLabel | null,
  active: boolean,
): string | null {
  if (!label || label === "best" || label === "good") return null;
  if (label === "blunder") {
    return active
      ? "bg-red-600/35 text-red-100 ring-1 ring-red-300/55"
      : "bg-red-600/20 text-red-100 hover:bg-red-600/28";
  }
  if (label === "mistake") {
    return active
      ? "bg-orange-500/35 text-orange-100 ring-1 ring-orange-300/55"
      : "bg-orange-500/20 text-orange-100 hover:bg-orange-500/28";
  }
  return active
    ? "bg-yellow-500/35 text-yellow-100 ring-1 ring-yellow-300/55"
    : "bg-yellow-500/20 text-yellow-100 hover:bg-yellow-500/28";
}

export function isAnalysisBoardBadReviewLabel(
  label: ComputerReviewLabel,
): boolean {
  return label === "inaccuracy" || label === "mistake" || label === "blunder";
}

export function annotationSeverityClass(
  label: ComputerReviewLabel | null,
  text: string,
): string {
  if (
    !label ||
    !isAnalysisBoardBadReviewLabel(label) ||
    !text.includes("[CA]")
  ) {
    return "border-white/15 bg-white/[0.04] text-white/75";
  }
  if (label === "blunder")
    return "border-red-300/35 bg-red-500/12 text-red-100";
  if (label === "mistake")
    return "border-orange-300/35 bg-orange-500/12 text-orange-100";
  return "border-yellow-300/35 bg-yellow-500/12 text-yellow-100";
}

export function stripAnalysisBoardComputerAnnotation(text: string): string {
  return text.replace(/\s*\[CA\][\s\S]*$/i, "").trim();
}

export function mergeAnalysisBoardComputerAnnotation(
  existing: string | undefined,
  computerSuffix: string,
): string {
  const base = stripAnalysisBoardComputerAnnotation(existing ?? "");
  return base ? `${base} ${computerSuffix}` : computerSuffix;
}

function labelTitle(label: ComputerReviewLabel): string {
  if (label === "best") return "Best";
  if (label === "good") return "Good";
  if (label === "inaccuracy") return "Inaccuracy";
  if (label === "mistake") return "Mistake";
  return "Blunder";
}

export function buildAnalysisBoardComputerAnnotation(params: {
  rootFen: string;
  ply: number;
  label: ComputerReviewLabel;
  bestMoveSan: string | null;
}): string {
  const title = labelTitle(params.label);
  if (!params.bestMoveSan) {
    return `[CA] ${title}. A stronger continuation was available.`;
  }
  return `[CA] ${title}. Better was ${plyPrefix(params.rootFen, params.ply)}${params.bestMoveSan}.`;
}

export function computeAnalysisBoardReviewSummary(params: {
  computerReviewByPly: Record<string, ComputerReviewEntry>;
  mainlineFens: string[];
  mainlineMoves: AnalysisBoardMove[];
  rootFen: string;
}): AnalysisBoardReviewSummaryBySide {
  const white = emptySideReviewSummary();
  const black = emptySideReviewSummary();
  const entries = Object.values(params.computerReviewByPly).sort(
    (a, b) => a.ply - b.ply,
  );
  const whiteItems: ComputerReviewEntry[] = [];
  const blackItems: ComputerReviewEntry[] = [];
  const winPercentsWhiteAfterMoves: number[] = [];
  const startColor = turnFromFen(params.rootFen);

  entries.forEach((entry) => {
    const fenBefore = params.mainlineFens[entry.ply - 1] ?? params.rootFen;
    const isWhiteMove = turnFromFen(fenBefore) === "w";
    const side = isWhiteMove ? white : black;
    const move = params.mainlineMoves[entry.ply - 1];
    const playedUci = move ? moveToUci(move) : null;
    const isBest =
      playedUci !== null &&
      entry.bestMoveUci !== null &&
      playedUci === entry.bestMoveUci.toLowerCase();
    const normalizedLabel = classifyAnalysisBoardComputerReviewLabel({
      isBest,
      winDrop: entry.winDrop,
    });
    side.total += 1;
    if (normalizedLabel === "best") side.best += 1;
    else if (normalizedLabel === "good") side.good += 1;
    else if (normalizedLabel === "inaccuracy") side.inaccuracy += 1;
    else if (normalizedLabel === "mistake") side.mistake += 1;
    else if (normalizedLabel === "blunder") side.blunder += 1;
    side.averageCpLoss += entry.cpLoss;

    if (isWhiteMove) {
      whiteItems.push(entry);
    } else {
      blackItems.push(entry);
    }

    const before = entry.winPercentBefore ?? 50;
    const moverAfter =
      entry.winPercentAfter ??
      Math.max(0, Math.min(100, before - entry.winDrop));
    const whiteAfter = isWhiteMove ? moverAfter : 100 - moverAfter;
    winPercentsWhiteAfterMoves.push(Math.max(0, Math.min(100, whiteAfter)));
  });

  const colorAccuracy = computeLichessGameAccuracyByColor({
    startColor,
    winPercentsWhiteAfterMoves,
  });

  const fallbackAccuracy = (sideEntries: ComputerReviewEntry[]) => {
    if (!sideEntries.length) return 0;
    const total = sideEntries.reduce((sum, entry) => {
      if (entry.moveAccuracy !== undefined) return sum + entry.moveAccuracy;
      const before = entry.winPercentBefore ?? 50;
      const after =
        entry.winPercentAfter ??
        Math.max(0, Math.min(100, before - entry.winDrop));
      return sum + computeMoveAccuracy(before, after);
    }, 0);
    return Math.round((total / sideEntries.length) * 10) / 10;
  };

  const finalize = (
    summary: AnalysisBoardSideReviewSummary,
    sideEntries: ComputerReviewEntry[],
    accuracy: number | null,
  ) => {
    if (summary.total <= 0) return summary;
    summary.accuracyPercent = accuracy ?? fallbackAccuracy(sideEntries);
    summary.averageCpLoss =
      Math.round((summary.averageCpLoss / summary.total) * 10) / 10;
    return summary;
  };

  return {
    white: finalize(white, whiteItems, colorAccuracy.white),
    black: finalize(black, blackItems, colorAccuracy.black),
    total: entries.length,
  };
}
