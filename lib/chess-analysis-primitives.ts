import { Chess } from "chess.js";
import { parseUciMove } from "@/lib/chess-engine-helpers";
import { safeLoadFen } from "@/lib/fen-validation";
import type { VariationMoveLike } from "@/lib/variation-id";

type MoveLike = {
  from: string;
  to: string;
  promotion?: string | null;
};

type AnalysisFrameLike = {
  fen: string;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  depth: number | null;
  multiPv: unknown[];
};

export function keepDeeperAnalysisFrame<T extends AnalysisFrameLike>(
  previous: T | null,
  next: T,
): T {
  if (!previous || previous.fen !== next.fen) return next;
  const previousDepth = previous.depth ?? -1;
  const nextDepth = next.depth ?? -1;
  if (nextDepth < previousDepth) {
    return previous;
  }
  return {
    ...next,
    scoreCp: next.scoreCp ?? previous.scoreCp,
    mateIn: next.mateIn !== null || next.scoreCp !== null ? next.mateIn : previous.mateIn,
    bestMoveUci: next.bestMoveUci ?? previous.bestMoveUci,
    bestMoveSan: next.bestMoveSan ?? previous.bestMoveSan,
    multiPv: next.multiPv.length > 0 ? next.multiPv : previous.multiPv,
  } as T;
}

export function parseDepth(line: string): number | null {
  const match = line.match(/\bdepth\s+(\d+)/);
  if (!match?.[1]) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function moveEquals<T extends MoveLike>(a: T | undefined, b: T): boolean {
  if (!a) return false;
  return (
    a.from === b.from &&
    a.to === b.to &&
    (a.promotion ?? null) === (b.promotion ?? null)
  );
}

export function toVariationMoves<T extends MoveLike>(moves: T[]): VariationMoveLike[] {
  return moves.map((move) => ({
    from: move.from,
    to: move.to,
    promotion: move.promotion ?? null,
  }));
}

export function isGameOverFen(fen: string): boolean {
  const chess = new Chess();
  if (!safeLoadFen(chess, fen)) return false;
  return chess.isGameOver();
}

export function resolveCheckmateEvalBarWhitePercent(fen: string): number | null {
  const chess = new Chess();
  if (!safeLoadFen(chess, fen)) return null;
  if (!chess.isCheckmate()) return null;
  const winner: "white" | "black" = chess.turn() === "w" ? "black" : "white";
  return winner === "white" ? 100 : 0;
}

export function createSnapshotId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `snap_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
}

export function bestMoveSanFromFen(fen: string, bestMoveUci: string | null): string | null {
  if (!bestMoveUci) return null;
  const parsed = parseUciMove(bestMoveUci);
  if (!parsed) return bestMoveUci;
  const chess = new Chess();
  if (!safeLoadFen(chess, fen)) return bestMoveUci;
  try {
    const move = chess.move(parsed);
    return move?.san ?? bestMoveUci;
  } catch {
    return bestMoveUci;
  }
}
