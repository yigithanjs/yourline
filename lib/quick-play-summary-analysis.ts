import { Chess } from "chess.js";

import { bestMoveSanFromFen } from "@/lib/chess-analysis-primitives";
import { parseUciMove as uciToMove } from "@/lib/chess-engine-helpers";
import { safeLoadFen } from "@/lib/fen-validation";
import {
  computeMasterReferenceAccuracyDiagnostics,
  computeMoveAccuracy,
  computePrecisionWeight,
  computePuzzleAccuracy,
  computeWinPercentFromCp,
  type MasterReferenceAccuracyDiagnostics,
  type MoveAccuracyDetail,
  type PuzzleAccuracyResult,
} from "@/lib/quick-play-feedback";
import { countCanonicalMasterReplayPlies } from "@/lib/quick-play-master-reference";
import { type PositionRow, type PlayerColor } from "@/lib/position-row";
import { normalizeEvalCp } from "@/lib/quick-play-summary-snapshot";
import {
  AnalysisCancelledError,
  type ReviewLineMove,
} from "@/lib/quick-play-review-analysis";
import { type AnalysisResult } from "@/lib/quick-play-stockfish";

export type QuickPlayLineMove = ReviewLineMove & {
  san: string;
};

export type QuickPlayLineScoringResult = {
  moveDetails: MoveAccuracyDetail[];
  accuracy: PuzzleAccuracyResult | null;
};

export type QuickPlayCanonicalMasterReferenceResult = {
  accuracy: number | null;
  comparableMoveCount: number;
  diagnostics: MasterReferenceAccuracyDiagnostics | null;
  moveDetails: MoveAccuracyDetail[];
  status: "ready" | "unavailable";
  unavailableReason: string | null;
};

type QuickPlayAnalyze = (
  fen: string,
  options?: {
    depth?: number;
    movetimeMs?: number;
    multiPv?: number;
    signal?: AbortSignal;
    searchMode?: "interactive" | "summary";
  },
) => Promise<AnalysisResult>;

type QuickPlayReviewAnalyze = (
  fen: string,
  multiPv?: number,
  signal?: AbortSignal,
) => Promise<AnalysisResult>;

const TERMINAL_EVAL_CP = 10_000;

function assertNotAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new AnalysisCancelledError();
  }
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function normalizeUci(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

export function toPlayerPerspectiveCp(rawCp: number, playerColor: PlayerColor) {
  const normalized = normalizeEvalCp(rawCp) ?? 0;
  return playerColor === "white" ? normalized : -normalized;
}

export function computeQuickPlayEvalDeltaCp(
  startCp: number,
  endCp: number,
  playerColor: PlayerColor,
) {
  const start = normalizeEvalCp(startCp) ?? 0;
  const end = normalizeEvalCp(endCp) ?? start;
  return toPlayerPerspectiveCp(end, playerColor) - toPlayerPerspectiveCp(start, playerColor);
}

export function resolveTerminalWhiteEvalCp(chess: Chess): number | null {
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? -TERMINAL_EVAL_CP : TERMINAL_EVAL_CP;
  }
  if (
    chess.isStalemate() ||
    chess.isInsufficientMaterial() ||
    chess.isThreefoldRepetition() ||
    chess.isDraw()
  ) {
    return 0;
  }
  return null;
}

export async function computeQuickPlayMasterDeltaFromStart(params: {
  analyze: QuickPlayAnalyze;
  startCp: number;
  position: Pick<PositionRow, "fen" | "master_line"> | null;
  currentHistoryLength: number;
  playerColor: PlayerColor;
  reviewDepth: number;
  reviewMoveTimeMs: number;
  signal?: AbortSignal;
}): Promise<number | null> {
  assertNotAborted(params.signal);
  if (!params.position?.master_line.length) return null;
  const masterReplay = new Chess();
  if (!safeLoadFen(masterReplay, params.position.fen)) {
    return null;
  }

  const replayPlies = Math.min(params.currentHistoryLength, params.position.master_line.length);
  for (let i = 0; i < replayPlies; i += 1) {
    const uci = params.position.master_line[i]?.uci;
    if (!uci) return null;
    const parsed = uciToMove(uci);
    if (!parsed) return null;
    const applied = masterReplay.move(parsed);
    if (!applied) return null;
  }

  const result = await params.analyze(masterReplay.fen(), {
    depth: params.reviewDepth,
    movetimeMs: params.reviewMoveTimeMs,
    searchMode: "summary",
    signal: params.signal,
  });

  assertNotAborted(params.signal);
  const masterEndCp = result.scoreCp;
  if (masterEndCp === null) return null;
  return computeQuickPlayEvalDeltaCp(params.startCp, masterEndCp, params.playerColor);
}

export async function evaluateQuickPlayLineScoring(params: {
  baseFen: string;
  moves: QuickPlayLineMove[];
  masterMovesUci: string[];
  playerColor: PlayerColor;
  getReviewAnalysis: QuickPlayReviewAnalyze;
  signal?: AbortSignal;
}): Promise<QuickPlayLineScoringResult> {
  assertNotAborted(params.signal);

  const accuracyDetails: MoveAccuracyDetail[] = [];
  const chess = new Chess();
  if (!safeLoadFen(chess, params.baseFen)) {
    return { moveDetails: accuracyDetails, accuracy: null };
  }

  const playerTurn = params.playerColor === "white" ? "w" : "b";
  let masterComparablePrefix = true;
  let userMoveIndex = 0;

  for (let idx = 0; idx < params.moves.length; idx += 1) {
    const move = params.moves[idx];
    if (!move) continue;
    const turnBefore = chess.turn();
    const fenBefore = chess.fen();
    const expectedMasterUci = params.masterMovesUci[idx] ?? null;
    const masterComparableBeforeMove = masterComparablePrefix && Boolean(expectedMasterUci);

    assertNotAborted(params.signal);
    const beforeResult = await params.getReviewAnalysis(fenBefore, 2, params.signal);
    assertNotAborted(params.signal);

    const applied = chess.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    });
    if (!applied) continue;

    const playedUci = `${applied.from}${applied.to}${applied.promotion ?? ""}`.toLowerCase();
    const isExactGameMove = Boolean(
      masterComparableBeforeMove && expectedMasterUci && playedUci === expectedMasterUci,
    );
    if (!expectedMasterUci || playedUci !== expectedMasterUci) {
      masterComparablePrefix = false;
    }
    if (turnBefore !== playerTurn) continue;
    userMoveIndex += 1;

    const terminalWhiteScore = resolveTerminalWhiteEvalCp(chess);
    const afterResult =
      terminalWhiteScore === null
        ? await params.getReviewAnalysis(chess.fen(), 1, params.signal)
        : null;
    assertNotAborted(params.signal);
    const beforeScore = beforeResult.scoreCp;

    const bestEntry =
      beforeResult.multiPv.find((entry) => entry.multipv === 1) ??
      beforeResult.multiPv[0] ??
      null;
    const secondEntry =
      beforeResult.multiPv.find((entry) => entry.multipv === 2) ?? bestEntry;
    if (bestEntry?.scoreCp === null || bestEntry?.scoreCp === undefined) continue;

    const beforePlayerRaw =
      beforeScore !== null && beforeScore !== undefined
        ? toPlayerPerspectiveCp(beforeScore, params.playerColor)
        : toPlayerPerspectiveCp(bestEntry.scoreCp, params.playerColor);
    const bestPlayer = toPlayerPerspectiveCp(bestEntry.scoreCp, params.playerColor);
    const bestMoveUci = bestEntry.bestMoveUci ?? null;
    const playedMatchesBestMove = Boolean(
      bestMoveUci && playedUci === normalizeUci(bestMoveUci),
    );
    if (
      !playedMatchesBestMove &&
      terminalWhiteScore === null &&
      (afterResult?.scoreCp === null || afterResult?.scoreCp === undefined)
    ) {
      continue;
    }
    const bestMoveSan = bestMoveSanFromFen(fenBefore, bestMoveUci);
    const secondPlayer = toPlayerPerspectiveCp(
      secondEntry?.scoreCp ?? bestEntry.scoreCp,
      params.playerColor,
    );
    const afterScore = terminalWhiteScore ?? afterResult?.scoreCp ?? bestEntry.scoreCp;
    const analyzedUserPlayer = toPlayerPerspectiveCp(afterScore, params.playerColor);
    const userPlayer = playedMatchesBestMove ? bestPlayer : analyzedUserPlayer;
    const beforeWinPercent = computeWinPercentFromCp(beforePlayerRaw);
    const bestWinPercent = computeWinPercentFromCp(bestPlayer);
    const afterWinPercent = playedMatchesBestMove
      ? bestWinPercent
      : computeWinPercentFromCp(userPlayer);
    const lossCp = Math.max(0, bestPlayer - userPlayer);
    const winPercentLoss = Math.max(0, bestWinPercent - afterWinPercent);
    let winAfterMaster: number | null = null;
    let vsMasterWinDelta: number | null = null;
    const masterMoveUci: string | null = expectedMasterUci;
    let masterMoveSan: string | null = null;

    if (masterComparableBeforeMove && expectedMasterUci) {
      const parsedMaster = uciToMove(expectedMasterUci);
      if (parsedMaster) {
        const masterReplay = new Chess();
        try {
          masterReplay.load(fenBefore);
          const masterApplied = masterReplay.move({
            from: parsedMaster.from,
            to: parsedMaster.to,
            promotion: parsedMaster.promotion,
          });
          if (masterApplied) {
            masterMoveSan = masterApplied.san;
            if (normalizeUci(expectedMasterUci) === playedUci) {
              winAfterMaster = afterWinPercent;
              vsMasterWinDelta = 0;
            } else {
              // Score both alternatives against the same root evaluation. Matching
              // the engine's first choice or ending the game needs no second search.
              const terminal = resolveTerminalWhiteEvalCp(masterReplay);
              const masterScore = terminal ?? (bestMoveUci && normalizeUci(bestMoveUci) === expectedMasterUci
                ? bestEntry.scoreCp
                : (await params.getReviewAnalysis(masterReplay.fen(), 1, params.signal)).scoreCp);
              assertNotAborted(params.signal);
              if (masterScore !== null && masterScore !== undefined) {
                const masterPlayer = toPlayerPerspectiveCp(masterScore, params.playerColor);
                winAfterMaster = computeWinPercentFromCp(masterPlayer);
                vsMasterWinDelta = round1(afterWinPercent - winAfterMaster);
              }
            }
          }
        } catch {
          assertNotAborted(params.signal);
          // An invalid historical move leaves this decision unscored.
        }
      }
    }

    const precisionDemandCp = Math.max(0, bestPlayer - secondPlayer);
    const weight = computePrecisionWeight(precisionDemandCp);
    const moveAccuracy = computeMoveAccuracy(beforeWinPercent, afterWinPercent);
    accuracyDetails.push({
      ply: userMoveIndex,
      san: applied.san,
      bestMoveSan,
      bestMoveUci,
      masterMoveSan,
      masterMoveUci,
      lossCp,
      moveAccuracy,
      weight,
      precisionDemandCp,
      winPercentBefore: beforeWinPercent,
      winPercentAfter: afterWinPercent,
      winPercentBest: bestWinPercent,
      winPercentLoss,
      winPercentAfterMaster: winAfterMaster,
      vsMasterWinDelta,
      isExactGameMove,
    });
  }

  const accuracy = userMoveIndex > 0 && accuracyDetails.length === userMoveIndex
    ? computePuzzleAccuracy(accuracyDetails)
    : null;
  return { moveDetails: accuracyDetails, accuracy };
}

export async function computeQuickPlayCanonicalMasterReference(params: {
  position: Pick<PositionRow, "fen" | "master_line"> | null;
  playerColor: PlayerColor;
  requiredUserMoves: number;
  evaluateUserLineScoring: (
    baseFen: string,
    moves: QuickPlayLineMove[],
    masterMovesUci: string[],
    options?: { signal?: AbortSignal },
  ) => Promise<QuickPlayLineScoringResult>;
  signal?: AbortSignal;
}): Promise<QuickPlayCanonicalMasterReferenceResult> {
  assertNotAborted(params.signal);
  if (!params.position) {
    return {
      accuracy: null,
      comparableMoveCount: 0,
      diagnostics: null,
      moveDetails: [],
      status: "unavailable",
      unavailableReason: "Reference data is unavailable for this puzzle.",
    };
  }
  if (!params.position.master_line.length) {
    return {
      accuracy: null,
      comparableMoveCount: 0,
      diagnostics: null,
      moveDetails: [],
      status: "unavailable",
      unavailableReason: "Master line data is missing for this puzzle.",
    };
  }

  const canonicalMasterLineUci = params.position.master_line.map((move) => move?.uci ?? "");
  if (canonicalMasterLineUci.some((uci) => !uci)) {
    return {
      accuracy: null,
      comparableMoveCount: 0,
      diagnostics: null,
      moveDetails: [],
      status: "unavailable",
      unavailableReason: "Master line is incomplete, so reference accuracy is unavailable.",
    };
  }

  const replayPlies = countCanonicalMasterReplayPlies({
    baseFen: params.position.fen,
    masterLineUci: canonicalMasterLineUci,
    playerColor: params.playerColor,
    requiredUserMoves: params.requiredUserMoves,
  });
  if (replayPlies < 1) {
    return {
      accuracy: null,
      comparableMoveCount: 0,
      diagnostics: null,
      moveDetails: [],
      status: "unavailable",
      unavailableReason: "Master line is too short to compute stable reference accuracy.",
    };
  }

  const canonicalMoves: QuickPlayLineMove[] = [];
  for (let i = 0; i < replayPlies; i += 1) {
    const uci = canonicalMasterLineUci[i];
    const parsed = uci ? uciToMove(uci) : null;
    if (!parsed) {
      return {
        accuracy: null,
        comparableMoveCount: 0,
        diagnostics: null,
        moveDetails: [],
        status: "unavailable",
        unavailableReason: "Master line data is invalid for this puzzle.",
      };
    }
    canonicalMoves.push({
      san: params.position.master_line[i]?.san ?? uci,
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion ?? null,
    });
  }

  const canonicalMasterSlice = canonicalMasterLineUci.slice(0, replayPlies);
  const result = await params.evaluateUserLineScoring(
    params.position.fen,
    canonicalMoves,
    canonicalMasterSlice,
    { signal: params.signal },
  );

  assertNotAborted(params.signal);
  const accuracy = result.accuracy?.puzzleAccuracy ?? null;
  if (accuracy === null || !Number.isFinite(accuracy)) {
    return {
      accuracy: null,
      comparableMoveCount: result.moveDetails.length,
      diagnostics: null,
      moveDetails: result.moveDetails,
      status: "unavailable",
      unavailableReason: "Master line is too short to compute stable reference accuracy.",
    };
  }

  const diagnostics = computeMasterReferenceAccuracyDiagnostics(result.moveDetails);
  return {
    accuracy,
    comparableMoveCount: result.moveDetails.length,
    diagnostics,
    moveDetails: result.moveDetails,
    status: "ready",
    unavailableReason: null,
  };
}
