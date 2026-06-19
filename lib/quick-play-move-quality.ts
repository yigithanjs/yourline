import { Chess, type Move } from "chess.js";

import { parseUciMove as uciToMove } from "@/lib/chess-engine-helpers";
import { safeLoadFen } from "@/lib/fen-validation";
import { type PlayerColor } from "@/lib/position-row";
import {
  classifySeverityFromWinDrop,
  computeWinPercentFromCp,
  severityToReviewColor,
} from "@/lib/quick-play-feedback";
import { normalizeEvalCp } from "@/lib/quick-play-summary-snapshot";
import {
  runQuickPlayReviewAnalysis,
  type ReviewAnalyze,
  type ReviewLineMove,
} from "@/lib/quick-play-review-analysis";

export type QuickPlayMoveQuality = "neutral" | "yellow" | "orange" | "red";

function moveMatchesUci(move: ReviewLineMove, bestMoveUci: string | null): boolean {
  if (!bestMoveUci) return false;
  const parsed = uciToMove(bestMoveUci);
  if (!parsed) return false;
  const parsedPromotion = parsed.promotion ? parsed.promotion.toLowerCase() : null;
  const movePromotion = move.promotion ? move.promotion.toLowerCase() : null;
  return move.from === parsed.from && move.to === parsed.to && movePromotion === parsedPromotion;
}

function toPlayerPerspectiveCp(rawCp: number, playerColor: PlayerColor) {
  const normalized = normalizeEvalCp(rawCp) ?? 0;
  return playerColor === "white" ? normalized : -normalized;
}

export function classifyMoveDropQuality(dropWinPoints: number): QuickPlayMoveQuality {
  const severity = classifySeverityFromWinDrop(dropWinPoints);
  const tone = severityToReviewColor(severity);
  if (tone === "yellow" || tone === "orange" || tone === "red") return tone;
  return "neutral";
}

export async function evaluateQuickPlayUserTrialMoveQuality(params: {
  analyze: ReviewAnalyze;
  baseFen: string;
  moves: ReviewLineMove[];
  masterMovesUci?: string[];
  playerColor: PlayerColor;
  reviewDepth: number;
  reviewMoveTimeMs: number;
  signal?: AbortSignal;
}): Promise<QuickPlayMoveQuality[]> {
  const signal = params.signal;
  const quality: QuickPlayMoveQuality[] = Array.from(
    { length: params.moves.length },
    () => "neutral",
  );
  const chess = new Chess();
  if (!safeLoadFen(chess, params.baseFen)) {
    return quality;
  }

  const playerTurn = params.playerColor === "white" ? "w" : "b";
  const masterMovesUci = params.masterMovesUci ?? [];
  const hasFullMasterCoverage = masterMovesUci.length >= params.moves.length;
  let masterComparablePrefix = hasFullMasterCoverage;

  const evalWithRetry = async (fen: string) => {
    return runQuickPlayReviewAnalysis({
      analyze: params.analyze,
      fen,
      depth: params.reviewDepth,
      movetimeMs: params.reviewMoveTimeMs,
      fallbackDepth: Math.min(30, params.reviewDepth + 2),
      fallbackMoveTimeMs: Math.min(8000, Math.max(1000, params.reviewMoveTimeMs * 2)),
      signal,
      searchMode: "summary",
      abortBehavior: "return_result",
      abortedSearchId: "quick_play_aborted",
    });
  };

  for (let idx = 0; idx < params.moves.length; idx += 1) {
    if (signal?.aborted) break;
    const move = params.moves[idx];
    if (!move) continue;
    const turnBefore = chess.turn();
    const fenBefore = chess.fen();
    const expectedMasterUci = masterMovesUci[idx] ?? null;
    const masterComparableBeforeMove = masterComparablePrefix && Boolean(expectedMasterUci);
    const beforeResult = await evalWithRetry(fenBefore);
    if (signal?.aborted) break;

    let applied: Move | null = null;
    try {
      applied = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion ?? undefined,
      });
    } catch {
      continue;
    }
    if (!applied) continue;

    const playedUci = `${applied.from}${applied.to}${applied.promotion ?? ""}`.toLowerCase();
    const isExactGameMove = Boolean(
      masterComparableBeforeMove && expectedMasterUci && playedUci === expectedMasterUci,
    );
    if (!expectedMasterUci || playedUci !== expectedMasterUci) {
      masterComparablePrefix = false;
    }
    if (turnBefore !== playerTurn) continue;
    if (isExactGameMove || moveMatchesUci(move, beforeResult.bestMoveUci)) {
      quality[idx] = "neutral";
      continue;
    }

    const afterResult = await evalWithRetry(chess.fen());
    if (signal?.aborted) break;
    const beforeScore = beforeResult.scoreCp;
    const afterScore = afterResult.scoreCp;
    if (beforeScore === null || afterScore === null) continue;

    const beforeUser = toPlayerPerspectiveCp(beforeScore, params.playerColor);
    const afterUser = toPlayerPerspectiveCp(afterScore, params.playerColor);
    const beforeWin = computeWinPercentFromCp(beforeUser);
    const afterWin = computeWinPercentFromCp(afterUser);
    const dropWinPoints = Math.max(0, beforeWin - afterWin);
    quality[idx] = classifyMoveDropQuality(dropWinPoints);
  }

  return quality;
}
