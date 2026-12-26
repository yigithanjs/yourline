"use client";

import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { firstLineObservation } from "@/lib/line-observations";
import { Chess, Move } from "chess.js";
import {
  Chessground,
  type ChessgroundApi,
  type ChessgroundConfig,
  type ChessgroundKey as Key,
} from "@/components/chessboard/chessground-runtime";
import {
  defaultQuickPlaySettings,
  readQuickPlaySettings,
  type QuickPlaySettings,
  writeQuickPlaySettings,
} from "@/lib/quick-play-settings";
import {
  defaultAnalysisEngineSettings,
  readAnalysisEngineSettings,
  resolveAnalysisEngineSettings,
  type AnalysisEngineSettings,
} from "@/lib/analysis-engine-settings";
import { resolveIsMobileAnalysisProfile } from "@/lib/analysis-device-profile";
import { saveAnalysisSnapshot, type AnalysisSnapshot } from "@/lib/analysis-board-storage";
import {
  buildMasterComparisonCopy,
  buildPuzzleAccuracyDiagnostics,
  INACCURACY_WIN_DROP,
  applySecondaryAccuracyAdjustment,
  applyMasterReferenceAccuracyAdjustment,
  buildQuickPlaySetSummary,
  buildSummaryFeedback,
  buildSummaryFeedbackFromTier,
  applyCriticalOutcomeGuards,
  computeMasterReferenceAccuracyDiagnostics,
  enforceMasterComparableTier,
  computeGapVsMaster,
  resolveCoreSummaryTier,
  compareSharedDecision,
  toUci,
  toNaturalDisplayName,
  toShortDisplayName,
  type MasterReferenceConfidence,
  type MasterReferenceAccuracyDiagnostics,
  type MoveAccuracyDetail,
  type MasterComparisonVerdict,
  type PuzzleAccuracyResult,
  type QuickPlayPuzzleRecord,
  type QuickPlaySetSummary,
  type SummaryFeedback,
  type SummaryTier,
} from "@/lib/quick-play-feedback";
import {
  computeOpeningFamilySessionStats,
  computeEraSessionStats,
  computeDifficultyBandSessionStats,
  deriveFocusRecommendation,
  type FocusRecommendation,
} from "@/lib/training-focus";
import { clearTrainingFocus, writeTrainingFocus } from "@/lib/training-focus-storage";
import {
  appendTrainingSession,
  readTrainingSessions,
  type TrainingSessionMode,
} from "@/lib/training-session-storage";
import {
  isRatingSparringOutplayedRecord,
  recordRatingSparringResult,
  resolveRatingSparringGoal,
} from "@/lib/rating-sparring-progress";
import { incrementRatingSparringCloudProgress } from "@/lib/rating-sparring-cloud-progress";
import { recordDailyQuestSession } from "@/lib/daily-quest-history-storage";
import {
  classifyPositionFingerprint,
  computeFingerprintSessionStats,
} from "@/lib/position-fingerprint";
import { LruCache } from "@/lib/lru-cache";
import {
  readPersistedAnalysis,
  writePersistedAnalysis,
} from "@/lib/analysis-engine-cache";
import {
  normalizePromotionPiece,
  resolvePromotionDecision,
  requiresPromotion,
  type PromotionPiece,
} from "@/lib/promotion";
import {
  formatEvalScoreCp,
} from "@/lib/quick-play-eval-display";
import {
  turnFromFen,
} from "@/lib/eval-orientation";
import { mapAnalysisScoreToEvalBarWhitePercent } from "@/lib/analysis-eval-bar";
import {
  bestMoveSanFromFen,
  createSnapshotId as makeSnapshotId,
  isGameOverFen,
  keepDeeperAnalysisFrame as keepDeeperFrame,
  moveEquals,
  resolveCheckmateEvalBarWhitePercent,
  toVariationMoves,
} from "@/lib/chess-analysis-primitives";
import {
  consumeResetChance,
  getInitialResetsRemaining,
} from "@/lib/quick-play-reset-counter";
import {
  consumeLessonEscapeReset,
  markLessonEscapeReset,
  type LessonRevealResumePayload,
} from "@/lib/quick-play-continuity";
import {
  clearQuickPlayLessonLocalState as clearLessonContinuitySnapshots,
  clearQuickPlayLessonResumeArtifacts as clearLessonResumeArtifacts,
  readQuickPlayLessonResetCounterSnapshot as readLessonResetCounterSnapshot,
  readQuickPlayLessonResumeSnapshot as readLessonResumeSnapshot,
  readQuickPlayLessonRevealPayload as readLessonRevealResumePayload,
  syncQuickPlayLessonResetCounterSnapshot,
  syncQuickPlayLessonResumeSnapshot,
  syncQuickPlayLessonRevealPayload,
} from "@/lib/quick-play-lesson-persistence";
import {
  resolveReviewQueueMode,
  resolveReviewRestartHref,
} from "@/lib/quick-play-review";
import {
  formatMasterReferenceStatusLine,
  formatSummaryAccuracyLabel,
  formatSummaryMasterAccuracyLabel,
  resolveSummaryMasterReferenceDisplay,
  resolveMasterReferenceStatusClass,
  type MasterReferenceDisplayStatus,
  type MasterReferenceStatus,
} from "@/lib/quick-play-summary-display";
import {
  recordActivationMilestone,
  syncActivationMilestones,
} from "@/lib/activation-milestones";
import {
  isEditableWheelTarget,
  resolveWheelDirection,
  WHEEL_NAVIGATION_COOLDOWN_MS,
} from "@/lib/quick-play-wheel-navigation";
import { safeLoadFen } from "@/lib/fen-validation";
import { requestProgressionCloudSync } from "@/lib/progression-cloud-sync";
import { ApiClientError, loadPositionReveal } from "@/lib/api/positions-client";
import type { PositionRevealContextRow } from "@/lib/position-api-types";
import {
  buildQuickPlayLegendEntries,
  buildQuickPlayPromptSegments,
} from "@/lib/quick-play-copy";
import {
  recordReviewOutcome,
  type WeakQueueMode,
  upsertWeakPosition,
} from "@/lib/training-spaced-repetition";
import {
  computeLessonStarsFromAccuracy,
  recordTrainingPathLessonResult,
} from "@/lib/training-path-progress";
import {
  summarizeSessionTiming,
  type PuzzleTimingRecord,
} from "@/lib/training-timing";
import { formatDailySetCountdown } from "@/lib/daily-set-countdown";
import {
  areVariationSequencesEqual,
  createVariationLineId,
  stableHash,
  validateVariation,
} from "@/lib/variation-id";
import {
  createMainlineNotationCursorTransitionState,
  resolveNotationCursorTransition,
  type NotationCursorTransitionReason,
} from "@/lib/notation-cursor-transition";
import { PromotionPicker } from "@/components/chess/promotion-picker";
import { DecisionTrainingSessionView } from "@/components/quick-play/decision-training-session-view";
import { QuickPlayDonePanel } from "@/components/quick-play/quick-play-done-panel";
import { QuickPlayPlayPanel } from "@/components/quick-play/quick-play-play-panel";
import { QuickPlayRevealControls } from "@/components/quick-play/quick-play-reveal-controls";
import { QuickPlayRevealNotation } from "@/components/quick-play/quick-play-reveal-notation";
import { QuickPlayRevealPanel } from "@/components/quick-play/quick-play-reveal-panel";
import { QuickPlayTargetLineShineStyle } from "@/components/quick-play/quick-play-target-line-shine-style";
import {
  QUICK_PLAY_ORIGINAL_FORK_BRUSH,
  QUICK_PLAY_USER_LINE_FORK_BRUSH,
  STOCKFISH_BEST_MOVE_BRUSH,
  STOCKFISH_BEST_MOVE_DRAWABLE,
} from "@/lib/chessground-best-move-arrow";
import {
  buildStockfishPvPreview,
  formatStockfishEval,
  sortStockfishMultiPvLines,
  type StockfishMultiPvLine,
} from "@/lib/stockfish-insight";
import { useBoardResize } from "@/lib/board-resize";
import { useChessgroundLayoutSync } from "@/lib/chessground-layout-sync";
import { LessonCompleteCelebration } from "@/components/quick-play/lesson-complete-celebration";
import { QuickPlaySummaryPanel } from "@/components/quick-play/quick-play-summary-panel";
import { useTrainingReply } from "@/components/quick-play/use-training-reply";
import {
  AnalysisBoardMaiaPanel,
  type AnalysisBoardMaiaMove,
} from "@/components/analysis-board/analysis-board-maia-panel";
import { useUiLocale } from "@/components/ui-locale-provider";
import {
  closeUnlockedAudioContext,
  getUnlockedAudioContext,
  startAudioUnlockTracking,
  warmAudioContextOnFirstGesture,
} from "@/lib/audio-unlock";
import { playChessMoveSound, type ChessMoveSoundType } from "@/lib/chess-move-sound";
import {
  createQuickPlaySummarySnapshot,
  normalizeEvalCp,
  type QuickPlaySummarySnapshot,
} from "@/lib/quick-play-summary-snapshot";
import { countCanonicalMasterReplayPlies } from "@/lib/quick-play-master-reference";
import {
  clearLessonAttemptSnapshot,
  hydrateLessonAttemptState,
  readLessonAttemptSnapshot,
  writeLessonAttemptSnapshot,
} from "@/lib/quick-play-attempt-storage";
import {
  parseUciMove as uciToMove,
  toDests,
} from "@/lib/chess-engine-helpers";
import {
  useQuickPlayStockfish,
  type AnalysisResult,
} from "@/lib/quick-play-stockfish";
import {
  AnalysisCancelledError,
  buildQuickPlayReviewLineScoringCacheKey,
  isAnalysisCancelledError,
  runQuickPlayReviewAnalysis,
} from "@/lib/quick-play-review-analysis";
import {
  classifyMoveDropQuality,
  evaluateQuickPlayUserTrialMoveQuality,
} from "@/lib/quick-play-move-quality";
import { type PlayerColor, type PositionRow } from "@/lib/position-row";
import {
  computeQuickPlayCanonicalMasterReference,
  computeQuickPlayEvalDeltaCp,
  computeQuickPlayMasterDeltaFromStart,
  evaluateQuickPlayLineScoring,
  resolveTerminalWhiteEvalCp,
  type QuickPlayCanonicalMasterReferenceResult,
  type QuickPlayLineScoringResult,
} from "@/lib/quick-play-summary-analysis";
import {
  isFinalRevealExit,
  LESSON_EXIT_CONFIRMATION_MESSAGE,
  shouldConfirmLessonExit,
} from "@/lib/quick-play-exit";
import { shouldFinalizeWithoutOpponentReply } from "@/lib/quick-play-move-flow";
import {
  buildLessonRestartHref,
  resolveLessonRestartId,
  type QuickPlaySessionSource,
} from "@/lib/quick-play-session-source";
import {
  areMaia2BrowserAssetsAvailable,
  getMaia2BrowserEngine,
  installMaia2BrowserAssets,
  isMaia2BrowserModelCached,
  type Maia2InstallProgress,
} from "@/lib/maia2/maia2-browser-engine";
import { MAIA2_DEFAULT_MASTERY_RATING, MAIA2_RATING_OPTIONS, toMaia2RatingCategory } from "@/lib/maia2/maia2-ratings";
import { scheduleInstalledMaia2Warmup } from "@/lib/maia2/maia2-session-warmup";

function isLocalPgnTrainingPositionId(positionId: string): boolean {
  return positionId.startsWith("pgn-training:");
}

type Phase = "play" | "summary" | "reveal" | "done";
type OpponentReplySource = "maia2" | "stockfish" | "historical" | null;
type RevealAnalysisLens = "stockfish" | "maia";
type MaiaPredictionStatus =
  | "idle"
  | "checking"
  | "install_required"
  | "installing"
  | "loading"
  | "ready"
  | "opening_unavailable"
  | "error";
type SaveScope = "position" | "full_game";
type SaveMenuPosition = {
  top: number;
  left: number;
  width: number;
};

type RatingSparringSetScore = {
  earned: number;
  currentScore: number;
  goal: number;
};

type MoveRow = {
  moveNumber: number;
  white?: string;
  black?: string;
};

type CachedRevealAnalysis = {
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  depthReached: number;
  targetDepth?: number;
  multiPv: StockfishMultiPvLine[];
};

type AnalysisDisplayScoreSnapshot = {
  fen: string;
  previousFen?: string | null;
  score: number | null;
  depth: number | null;
  mateIn: number | null;
  multiPv: StockfishMultiPvLine[];
};

type AnalysisFrame = {
  fen: string;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  depth: number | null;
  multiPv: StockfishMultiPvLine[];
};

const MAX_FULL_MOVES = 4;
const STOCKFISH_REVEAL_VISIBILITY_KEY = "yourline.quickPlay.showStockfish";
const REVEAL_ANALYSIS_MAX_DEPTH = 30;
const REVEAL_ANALYSIS_DEEPEN_STEP = 4;

const MAIA_PREDICTION_DEBOUNCE_MS = 180;
const START_FEN = new Chess().fen();
const MASTER_ACCURACY_TRACE_STORAGE_KEY = "yourline.dev.master-accuracy-trace.v1";
const MASTER_ACCURACY_TRACE_QUERY_KEY = "traceMasterAccuracy";
const REVEAL_ANALYSIS_NAV_IDLE_MS = 220;
const REVEAL_ANALYSIS_QUICK_DEPTH = 8;
const REVEAL_ANALYSIS_QUICK_MOVETIME_MS = 550;

function quickPlayDrawableConfig(clearShapes: boolean) {
  if (!clearShapes) return STOCKFISH_BEST_MOVE_DRAWABLE;
  return {
    ...STOCKFISH_BEST_MOVE_DRAWABLE,
    shapes: [],
    autoShapes: [],
  };
}

type MoveSoundType = ChessMoveSoundType;

type FullGameMove = {
  san: string;
  from: string;
  to: string;
  promotion?: string | null;
};

type BranchAnchor = { section: "fullgame"; ply: number };

type VariationLine = {
  id: string;
  moves: FullGameMove[];
  kind: "user_trial" | "analysis";
  label?: string;
  moveQuality?: MoveQuality[];
};

type VariationGroup = {
  anchor: BranchAnchor;
  baseFen: string;
  lines: VariationLine[];
};

type MoveQuality = "neutral" | "yellow" | "orange" | "red";

type ResolvedVariationLine = {
  anchor: BranchAnchor;
  id: string;
  moves: FullGameMove[];
  cursor: number;
  kind: "user_trial" | "analysis";
  label?: string;
  moveQuality?: MoveQuality[];
};

type EphemeralNotice = {
  id: number;
  text: string;
  tone: "info" | "success";
  expiresAt: number;
} | null;

type PromotionRequestState = {
  from: Key;
  to: Key;
  phase: "play" | "reveal";
};

type UserTrialDivergencePreview = {
  anchorPly: number;
  lineAnchorPly: number;
  lineId: string;
  baseFen: string;
  lineMoves: FullGameMove[];
  branchCursor: number;
  originalMove: FullGameMove;
  userTrialMove: FullGameMove;
};

type NaturalUserTrialVariation = {
  anchor: BranchAnchor;
  lineId: string;
  baseFen: string;
  moves: FullGameMove[];
  moveQuality?: MoveQuality[];
};

type SetBoardFromChessOptions = {
  deferUi?: boolean;
  lockInteraction?: boolean;
  skipConfigSync?: boolean;
};

function resolveMaia2ReplyRatings(params: {
  sessionSource?: QuickPlaySessionSource;
  opponentColor: PlayerColor;
  playerColor: PlayerColor;
}): { eloSelf: number; eloOppo: number } {
  const ratingSparring = params.sessionSource?.ratingSparring;
  if (ratingSparring) {
    return {
      eloSelf:
        params.opponentColor === "white"
          ? ratingSparring.whiteRating
          : ratingSparring.blackRating,
      eloOppo:
        params.playerColor === "white"
          ? ratingSparring.whiteRating
          : ratingSparring.blackRating,
    };
  }

  return {
    eloSelf: MAIA2_DEFAULT_MASTERY_RATING,
    eloOppo: MAIA2_DEFAULT_MASTERY_RATING,
  };
}

function resolveDefaultMaiaPredictionRating(
  sessionSource: QuickPlaySessionSource | undefined,
): number {
  const ratingSparring = sessionSource?.ratingSparring;
  if (!ratingSparring) return MAIA2_DEFAULT_MASTERY_RATING;
  const averageRating = Math.round((ratingSparring.whiteRating + ratingSparring.blackRating) / 2);
  return MAIA2_RATING_OPTIONS[toMaia2RatingCategory(averageRating)];
}

function readMasterAccuracyTraceEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const queryValue = params.get(MASTER_ACCURACY_TRACE_QUERY_KEY);
    if (queryValue === "1" || queryValue === "true") return true;
  } catch {
    // Ignore URL parsing errors.
  }

  try {
    const stored = window.localStorage.getItem(MASTER_ACCURACY_TRACE_STORAGE_KEY);
    if (stored === "1" || stored === "true") return true;
  } catch {
    // Ignore localStorage failures.
  }
  return false;
}

function ensureFullyVisibleInContainer(
  container: HTMLElement,
  target: HTMLElement,
  padding = 8,
) {
  const containerRect = container.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();

  const overflowTop = containerRect.top + padding - targetRect.top;
  if (overflowTop > 0) {
    container.scrollTop -= overflowTop;
    return;
  }

  const overflowBottom = targetRect.bottom - (containerRect.bottom - padding);
  if (overflowBottom > 0) {
    container.scrollTop += overflowBottom;
  }
}

function fullMoveNumberFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const fullMove = Number(parts[5] ?? "1");
  if (!Number.isFinite(fullMove) || fullMove <= 0) return 1;
  return Math.floor(fullMove);
}

function plyCountFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const turn = parts[1] === "b" ? "b" : "w";
  const fullMove = Number.parseInt(parts[5] ?? "1", 10);
  const safeFullMove = Number.isFinite(fullMove) && fullMove > 0 ? fullMove : 1;
  return (safeFullMove - 1) * 2 + (turn === "b" ? 1 : 0);
}

function maiaMoveSanFromFen(fen: string, uci: string): string {
  const parsed = uciToMove(uci);
  if (!parsed) return uci;
  const chess = new Chess();
  try {
    chess.load(fen);
    const move = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    return move?.san ?? uci;
  } catch {
    return uci;
  }
}

function formatMaiaInstallProgress(progress: Maia2InstallProgress | null): string | null {
  if (!progress) return null;
  if (progress.phase === "downloading-model" && progress.totalBytes) {
    const percent = Math.min(100, Math.round((progress.loadedBytes / progress.totalBytes) * 100));
    return `Installing Maia... ${percent}%`;
  }
  if (progress.phase === "checking") return "Checking Maia install...";
  if (progress.phase === "downloading-model") return "Downloading Maia model...";
  if (progress.phase === "caching-model") return "Caching Maia model...";
  if (progress.phase === "warming-runtime") return "Warming Maia runtime...";
  if (progress.phase === "verifying") return "Verifying Maia...";
  if (progress.phase === "ready") return "Maia is ready.";
  return null;
}

function delayMs(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function scrollPageTopInstant(): void {
  if (typeof window === "undefined") return;
  window.scrollTo(0, 0);
  // Fallbacks for mobile browsers with inconsistent scroll roots.
  if (typeof document !== "undefined") {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
}

async function waitRemainingMs(startedAtMs: number, targetMs: number) {
  const elapsed = Date.now() - startedAtMs;
  const remaining = targetMs - elapsed;
  if (remaining > 0) {
    await delayMs(remaining);
  }
}

function anchorKey(anchor: BranchAnchor) {
  return `fullgame:${anchor.ply}`;
}

function moveMatchesInput(
  move: FullGameMove | undefined,
  from: string,
  to: string,
  promotion: string | null,
) {
  if (!move) return false;
  const expectedPromotion = move.promotion ? move.promotion.toLowerCase() : null;
  return move.from === from && move.to === to && (expectedPromotion === null || expectedPromotion === promotion);
}

function buildVariationId(anchor: BranchAnchor, moves: FullGameMove[]): string {
  return createVariationLineId(anchorKey(anchor), toVariationMoves(moves));
}

function areMoveQualityArraysEqual(first?: MoveQuality[], second?: MoveQuality[]): boolean {
  if (!first && !second) return true;
  if (!first || !second) return false;
  if (first.length !== second.length) return false;
  for (let i = 0; i < first.length; i += 1) {
    if (first[i] !== second[i]) return false;
  }
  return true;
}

function areVariationLinesEquivalent(first: VariationLine[], second: VariationLine[]): boolean {
  if (first.length !== second.length) return false;
  for (let i = 0; i < first.length; i += 1) {
    const a = first[i];
    const b = second[i];
    if (!a || !b) return false;
    if (a.id !== b.id) return false;
    if (a.kind !== b.kind) return false;
    if ((a.label ?? "") !== (b.label ?? "")) return false;
    if (!areMoveQualityArraysEqual(a.moveQuality, b.moveQuality)) return false;
    if (!areVariationSequencesEqual(toVariationMoves(a.moves), toVariationMoves(b.moves))) {
      return false;
    }
  }
  return true;
}

function buildNaturalUserTrialVariation({
  startPly,
  fullGameMoves,
  fullGameFens,
  fallbackBaseFen,
  userTrialMoves,
  lineId,
  moveQuality,
}: {
  startPly: number;
  fullGameMoves: FullGameMove[];
  fullGameFens: string[];
  fallbackBaseFen: string;
  userTrialMoves: FullGameMove[];
  lineId: string;
  moveQuality?: MoveQuality[];
}): NaturalUserTrialVariation | null {
  const comparableMoves = Math.min(
    userTrialMoves.length,
    Math.max(fullGameMoves.length - startPly, 0),
  );
  let divergenceOffset = -1;
  for (let offset = 0; offset < comparableMoves; offset += 1) {
    const originalMove = fullGameMoves[startPly + offset];
    const userMove = userTrialMoves[offset];
    if (!originalMove || !userMove || !moveEquals(userMove, originalMove)) {
      divergenceOffset = offset;
      break;
    }
  }

  if (divergenceOffset < 0) {
    divergenceOffset = userTrialMoves.length > comparableMoves ? comparableMoves : -1;
  }
  if (divergenceOffset < 0) return null;

  const anchorPly = startPly + divergenceOffset;
  const moves = userTrialMoves.slice(divergenceOffset);
  if (!moves.length) return null;

  return {
    anchor: { section: "fullgame", ply: anchorPly },
    lineId: `${lineId}:from:${anchorPly}`,
    baseFen: fullGameFens[anchorPly] ?? fallbackBaseFen,
    moves,
    moveQuality: moveQuality?.slice(divergenceOffset),
  };
}

function oppositeColor(color: PlayerColor): PlayerColor {
  return color === "white" ? "black" : "white";
}

function readRevealStockfishVisibilityPreference(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(STOCKFISH_REVEAL_VISIBILITY_KEY) === "1";
}

function writeRevealStockfishVisibilityPreference(enabled: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STOCKFISH_REVEAL_VISIBILITY_KEY, enabled ? "1" : "0");
}

export function formatAnalysisScore(params: {
  scoreCp: number | null;
  mateIn: number | null;
  terminal: boolean;
}): string {
  if (params.terminal) return "-";
  if (params.mateIn !== null) {
    const sign = params.mateIn > 0 ? "+" : "-";
    return `${sign}M${Math.abs(params.mateIn)}`;
  }
  if (params.scoreCp === null) return "--";
  return formatEvalScoreCp(params.scoreCp);
}

function buildMoveRows(history: Move[]) {
  const rows: MoveRow[] = [];
  let row: MoveRow = { moveNumber: 1 };
  for (const move of history) {
    if (move.color === "w" && row.black) {
      rows.push(row);
      row = { moveNumber: rows.length + 1 };
    }
    if (move.color === "w") row.white = move.san;
    else row.black = move.san;
    if (move.color === "b") {
      rows.push(row);
      row = { moveNumber: rows.length + 1 };
    }
  }
  if (row.white || row.black) rows.push(row);
  return rows;
}

function takeLegalMovePrefix(baseFen: string, moves: FullGameMove[]): FullGameMove[] {
  const chess = new Chess();
  if (!safeLoadFen(chess, baseFen)) return [];
  const sanitized: FullGameMove[] = [];
  for (const move of moves) {
    try {
      const applied = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion ?? undefined,
      });
      if (!applied) break;
      sanitized.push({
        san: move.san,
        from: move.from,
        to: move.to,
        promotion: move.promotion ?? null,
      });
    } catch {
      break;
    }
  }
  return sanitized;
}

function buildQuickSnapshotTitle({
  trainingSideName,
  mainlineMoves,
}: {
  trainingSideName: string;
  mainlineMoves: FullGameMove[];
}) {
  const first = mainlineMoves[0]?.san;
  const second = mainlineMoves[1]?.san;
  const linePrefix = first && second ? `${first} ${second}` : first ?? "line";
  return `${trainingSideName} - ${linePrefix}`;
}

function extractRootFenFromPgn(pgn: string): string {
  const fenMatch = pgn.match(/\[FEN\s+"([^"]+)"\]/i);
  return fenMatch?.[1]?.trim() || START_FEN;
}

function buildPhaseTwoQualityFromMoveDetails({
  baseFen,
  moves,
  moveDetails,
  playerColor,
}: {
  baseFen: string;
  moves: FullGameMove[];
  moveDetails: MoveAccuracyDetail[];
  playerColor: PlayerColor;
}): MoveQuality[] {
  const phaseTwoQuality: MoveQuality[] = Array.from({ length: moves.length }, () => "neutral");
  const replay = new Chess();
  try {
    replay.load(baseFen);
  } catch {
    return phaseTwoQuality;
  }
  let detailIdx = 0;
  for (let plyIdx = 0; plyIdx < moves.length; plyIdx += 1) {
    const plyMove = moves[plyIdx];
    if (!plyMove) continue;
    const turnBefore = replay.turn();
    const applied = replay.move({
      from: plyMove.from,
      to: plyMove.to,
      promotion: plyMove.promotion ?? undefined,
    });
    if (!applied) continue;
    if ((turnBefore === "w" ? "white" : "black") !== playerColor) continue;
    const detail = moveDetails[detailIdx];
    detailIdx += 1;
    if (!detail) continue;
    phaseTwoQuality[plyIdx] = detail.isExactGameMove
      ? "neutral"
      : classifyMoveDropQuality(detail.winPercentLoss);
  }
  return phaseTwoQuality;
}

export function QuickPlayClient({
  positions: incomingPositions,
  sessionSource,
}: {
  positions: PositionRow[];
  sessionSource?: QuickPlaySessionSource;
}) {
  const { locale } = useUiLocale();
  const quickPlayText = useMemo(() => {
    if (locale === "tr") {
      return {
        quickPlay: "Günlük Set",
        noPositions: "Pozisyon bulunamadi. Baslamak için Supabase'e pozisyon ekleyin.",
        puzzle: "Bulmaca",
        youAreInShoes: "sunun yerindesin",
        against: "karsi",
        moveQuestion: "Hamle",
        howContinue: "nasil devam edersin?",
        playPromptLine:
          "{master} tarafindasin, rakibin {opponent}. Hamle {moveNumber}. Nasil devam edersin?",
        preparingReview: "Inceleme hazirlaniyor...",
        stockfishThinking: "Rakip düsünüyor...",
        moves: "Hamleler",
        finishNow: "hemen bitir",
        resetPosition: "pozisyonu sifirla",
        partialAttempt: "Kismi deneme: erken bitirildi",
        didYouPlayBetter: "Ustadan daha iyi oynadin mi?",
        continue: "devam et",
        calculating: "hesaplaniyor...",
        exploreMasterInPosition: "Bu pozisyonda {master} nasil oynadi, incele.",
        revealGuide:
          "Açiga çikarma iki seyi gösterir: {master} bu pozisyonda ne oynadi ve motor burada hangi plani seviyor.",
        hideAnalysis: "Analizi gizle",
        showAnalysis: "Analizi göster",
        stockfishLoading: "Stockfish yükleniyor...",
        eval: "Degerlendirme",
        best: "En iyi",
        loadingShort: "yükleniyor...",
        returnToOriginalGame: "orijinal oyuna dön",
        fullGameUnavailable: "Tam oyun mevcut degil.",
        yourLine: "Senin hattin",
        deleteVariation: "varyanti sil",
        step: "adim",
        targetLineEndsHere: "Hedef hattin burada bitiyor. Oyunun kalanini inceleyebilirsin.",
        first: "ilk",
        prev: "önceki",
        next: "sonraki",
        last: "son",
        nextPuzzle: "sonraki bulmaca",
        youLabel: "Sen",
        stockfishLabel: "Stockfish",
        maiaPrediction: "Maia's prediction",
        maiaPredictionSubtitle: "Human-likely moves for the current position.",
        maiaRating: "Rating",
        maiaInstallRequired: "Install Maia-2 once to see predictions in review.",
        maiaInstall: "Install Maia",
        maiaInstalling: "Installing Maia...",
        maiaLoading: "Maia is thinking...",
        maiaOpeningUnavailable:
          "Maia-2 predictions are hidden in the first 10 plies because this model was trained for post-opening positions.",
        maiaNoMoves: "No legal moves from this position.",
        maiaUnavailable: "Maia prediction is unavailable for this position.",
        maiaRefresh: "Refresh Maia prediction",
        maiaPromote: "Move Maia panel to the top",
        maiaRestore: "Move Stockfish and notation back to the top",
        showMaiaLens: "Show Maia predictions",
        showStockfishLens: "Show Stockfish analysis",
        saveStartPosition: "kaydet: pozisyondan baslat",
        saveFullGame: "kaydet: tam oyun",
        savePositionShort: "pozisyonu kaydet",
        saveFullGameShort: "tam oyunu kaydet",
        saving: "kaydediliyor...",
        openSaveOptions: "Kaydetme seçeneklerini aç",
        saveOptionStartPosition: "Pozisyondan baslat (varsayilan)",
        saveOptionFullGame: "Tam oyunu al",
        normalBoard: "normal tahta",
        flipBoard: "tahtayi çevir",
        setComplete: "Set tamamlandi",
        puzzlesCompleted: "bulmaca tamamlandi.",
        setAccuracy: "Set dogrulugu",
        trend: "Trend",
        verdictDistribution: "Karar dagilimi",
        topCriticalMoments: "En kritik anlar",
        noMajorDrops: "Bu sette büyük taktik düsüs tespit edilmedi.",
        continuePlan: "Plana devam et",
        runFixPack: "3 pozisyonluk düzeltme paketi",
        reviewWeakPositions: "Zayif pozisyonlari gözden geçir",
        needMoreData: "Odak plani için daha güvenilir veriye ihtiyaç var. Bir temanin en az 8 örnege ulasmasi için daha fazla set tamamla.",
        restartSession: "Oturumu yeniden baslat",
        backToDashboard: "Panele dön",
        quickPlaySession: "Günlük Set oturumu",
        dailyResetIn: "Sifirlanmaya kalan",
        trainingPathLesson: "Ustalik Yolu dersi",
        weakQueueCleanup: "Zayif sira temizligi",
        cleanupModeLabel: "Temizlik",
        cleanupResult: "Temizlik sonucu",
        activeRepairModeLabel: "Aktif onarim",
        fixedRetentionModeLabel: "Sabit tutma",
        reviewOutcomeFixed: "sabitlenen",
        reviewOutcomeKeptActive: "aktif kalan",
        reviewOutcomeRetainedFixed: "sabit kalan",
        reviewOutcomeReopenedActive: "yeniden aktif",
        trendImproving: "iyilesiyor",
        trendDropping: "düsüyor",
        trendStable: "stabil",
        tierExactMatch: "Tam eslesme",
        tierBetterThanGame: "Oyundan daha iyi",
        tierSolid: "Saglam",
        tierSlightlyWorse: "Biraz daha kötü",
        tierOffPlan: "Plan disi",
        saveSnapshotFullGameSuccess: "Tam oyun Analiz Tahtasina kaydedildi.",
        saveSnapshotPositionSuccess: "Bu pozisyondan Analiz Tahtasina kaydedildi.",
        saveSnapshotFailed: "Analiz anlik görüntüsü kaydedilemedi.",
goDeeperTitle: "Hedef analiz derinligini 4 artir",
goDeeperAria: "Hedef analiz derinligini 4 artir",
        stockfishStillLoading: "Stockfish hala yükleniyor",
        gameIsOver: "Oyun bitti",
        playBestMoveOnBoard: "En iyi hamleyi tahtada oyna",
        noBestMoveAvailable: "En iyi hamle mevcut degil",
      };
    }
    if (locale === "fr") {
      return {
        quickPlay: "Set du jour",
        noPositions: "Aucune position trouvée. Ajoutez des positions dans Supabase pour commencer.",
        puzzle: "Puzzle",
        youAreInShoes: "Vous êtes à la place de",
        against: "contre",
        moveQuestion: "Coup",
        howContinue: "comment continuez-vous ?",
        playPromptLine:
          "Vous êtes du côté de {master} contre {opponent}. Coup {moveNumber}. Comment continuez-vous ?",
        preparingReview: "Préparation de la revue...",
        stockfishThinking: "L'adversaire réfléchit...",
        moves: "Coups",
        finishNow: "terminer maintenant",
        resetPosition: "réinitialiser la position",
        partialAttempt: "Tentative partielle : terminée plus tôt",
        didYouPlayBetter: "Avez-vous mieux joué que le maître ?",
        continue: "continuer",
        calculating: "calcul...",
        exploreMasterInPosition: "Explorez comment {master} a joué cette position.",
        revealGuide:
          "La révélation répond à deux questions : ce que {master} a joué ici, et ce que le moteur préfère dans cette position.",
        hideAnalysis: "Masquer l'analyse",
        showAnalysis: "Afficher l'analyse",
        stockfishLoading: "Chargement de Stockfish...",
        eval: "Éval",
        best: "Meilleur",
        loadingShort: "chargement...",
        returnToOriginalGame: "retour à la partie originale",
        fullGameUnavailable: "Partie complète indisponible.",
        yourLine: "Votre ligne",
        deleteVariation: "supprimer la variante",
        step: "étape",
        targetLineEndsHere: "Votre ligne cible se termine ici. Vous pouvez explorer le reste de la partie.",
        first: "premier",
        prev: "préc",
        next: "suiv",
        last: "dernier",
        nextPuzzle: "puzzle suivant",
        youLabel: "Vous",
        stockfishLabel: "Stockfish",
        maiaPrediction: "Prédiction de Maia",
        maiaPredictionSubtitle: "Coups probables humains pour la position actuelle.",
        maiaRating: "Niveau",
        maiaInstallRequired: "Installez Maia-2 une fois pour voir les prédictions en revue.",
        maiaInstall: "Installer Maia",
        maiaInstalling: "Installation de Maia...",
        maiaLoading: "Maia réfléchit...",
        maiaOpeningUnavailable:
          "Les prédictions Maia-2 sont masquées pendant les 10 premiers demi-coups, car ce modèle a été entraîné pour les positions après l'ouverture.",
        maiaNoMoves: "Aucun coup légal dans cette position.",
        maiaUnavailable: "La prédiction Maia est indisponible pour cette position.",
        maiaRefresh: "Actualiser la prédiction Maia",
        maiaPromote: "Placer le panneau Maia en haut",
        maiaRestore: "Remettre Stockfish et la notation en haut",
        showMaiaLens: "Afficher Maia",
        showStockfishLens: "Afficher Stockfish",
        saveStartPosition: "sauver : depuis la position",
        saveFullGame: "sauver : partie complète",
        savePositionShort: "sauver position",
        saveFullGameShort: "sauver partie",
        saving: "sauvegarde...",
        openSaveOptions: "Ouvrir les options de sauvegarde",
        saveOptionStartPosition: "Depuis la position (par défaut)",
        saveOptionFullGame: "Prendre la partie complète",
        normalBoard: "échiquier normal",
        flipBoard: "retourner l'échiquier",
        setComplete: "Set terminé",
        puzzlesCompleted: "puzzles terminés.",
        setAccuracy: "Précision du set",
        trend: "Tendance",
        verdictDistribution: "Répartition des verdicts",
        topCriticalMoments: "Moments critiques",
        noMajorDrops: "Aucune grosse chute tactique détectée dans ce set.",
        continuePlan: "Continuer le plan",
        runFixPack: "Pack correctif de 3 positions",
        reviewWeakPositions: "Revoir les positions faibles",
        needMoreData: "Pas assez de données fiables pour construire un plan. Terminez plus de sets jusqu'à 8 positions par thème.",
        restartSession: "Recommencer la session",
        backToDashboard: "Retour au dashboard",
        quickPlaySession: "Session set du jour",
        dailyResetIn: "Reinitialisation dans",
        trainingPathLesson: "Leçon du parcours de maitrise",
        weakQueueCleanup: "Nettoyage de file faible",
        cleanupModeLabel: "Nettoyage",
        cleanupResult: "Résultat du nettoyage",
        activeRepairModeLabel: "Reparation active",
        fixedRetentionModeLabel: "Retention fixe",
        reviewOutcomeFixed: "corrigees",
        reviewOutcomeKeptActive: "restees actives",
        reviewOutcomeRetainedFixed: "restees corrigees",
        reviewOutcomeReopenedActive: "reouvertes actives",
        trendImproving: "en hausse",
        trendDropping: "en baisse",
        trendStable: "stable",
        tierExactMatch: "Correspondance exacte",
        tierBetterThanGame: "Mieux que la partie",
        tierSolid: "Solide",
        tierSlightlyWorse: "Légèrement pire",
        tierOffPlan: "Hors plan",
        saveSnapshotFullGameSuccess: "Partie complete sauvegardee dans l'Echiquier d'analyse.",
        saveSnapshotPositionSuccess: "Sauvegarde depuis cette position vers l'Echiquier d'analyse.",
        saveSnapshotFailed: "Impossible de sauvegarder le snapshot d'analyse.",
goDeeperTitle: "Augmenter la profondeur cible d'analyse de 4",
goDeeperAria: "Augmenter la profondeur cible d'analyse de 4",
        stockfishStillLoading: "Stockfish est encore en chargement",
        gameIsOver: "Partie terminee",
        playBestMoveOnBoard: "Jouer le meilleur coup sur l'echiquier",
        noBestMoveAvailable: "Aucun meilleur coup disponible",
      };
    }
    if (locale === "hi") {
      return {
        quickPlay: "???? ???",
        noPositions: "??? ?????? ???? ????? ???? ???? ?? ??? Supabase ??? ?????? ???????",
        puzzle: "????",
        youAreInShoes: "?? ???",
        against: "?? ?????",
        moveQuestion: "???",
        howContinue: "???? ???? ???????",
        playPromptLine:
          "?? {master} ?? ??? ?? {opponent} ?? ????? ??? ??? ???? ??? {moveNumber}. ???? ???? ???????",
        preparingReview: "?????? ????? ?? ??? ??...",
        stockfishThinking: "????????????? ??? ??? ??...",
        moves: "?????",
        finishNow: "??? ?????? ????",
        resetPosition: "?????? ????? ????",
        partialAttempt: "????? ??????: ????? ?????? ???? ???",
        didYouPlayBetter: "???? ???? ?????? ?? ????? ?????",
        continue: "???? ????",
        calculating: "???????? ?? ??? ??...",
        exploreMasterInPosition: "????? ?? {master} ?? ?? ?????? ???? ?????",
        revealGuide:
          "Reveal ?? ?????? ?? ???? ???? ??: {master} ?? ???? ???? ????, ?? engine ?? position ??? ???? ???? ???? ???",
        hideAnalysis: "???????? ??????",
        showAnalysis: "???????? ??????",
        stockfishLoading: "Stockfish ??? ?? ??? ??...",
        eval: "????",
        best: "???????????",
        loadingShort: "??? ?? ??? ??...",
        returnToOriginalGame: "??? ??? ?? ?????",
        fullGameUnavailable: "???? ??? ?????? ???? ???",
        yourLine: "???? ????",
        deleteVariation: "??????? ?????",
        step: "?????",
        targetLineEndsHere: "???? ?????? ???? ???? ???? ???? ??? ?? ???? ??? ??? ???? ????",
        first: "????",
        prev: "?????",
        next: "????",
        last: "?????",
        nextPuzzle: "???? ????",
        youLabel: "??",
        stockfishLabel: "Stockfish",
        maiaPrediction: "Maia prediction",
        maiaPredictionSubtitle: "Current position ke human-likely moves.",
        maiaRating: "Rating",
        maiaInstallRequired: "Review me predictions dekhne ke liye Maia-2 ek baar install karein.",
        maiaInstall: "Maia install karein",
        maiaInstalling: "Maia install ho raha hai...",
        maiaLoading: "Maia soch raha hai...",
        maiaOpeningUnavailable:
          "Maia-2 predictions first 10 plies me hidden hain, kyunki model post-opening positions ke liye trained hai.",
        maiaNoMoves: "Is position se koi legal move nahi hai.",
        maiaUnavailable: "Is position ke liye Maia prediction unavailable hai.",
        maiaRefresh: "Maia prediction refresh karein",
        maiaPromote: "Maia panel ko upar le jayein",
        maiaRestore: "Stockfish aur notation ko wapas upar le jayein",
        showMaiaLens: "Maia predictions dikhayein",
        showStockfishLens: "Stockfish analysis dikhayein",
        saveStartPosition: "???: ?????? ?? ????",
        saveFullGame: "???: ???? ???",
        savePositionShort: "?????? ??? ????",
        saveFullGameShort: "???? ??? ??? ????",
        saving: "??? ?? ??? ??...",
        openSaveOptions: "??? ?????? ?????",
        saveOptionStartPosition: "?????? ?? ???? (????????)",
        saveOptionFullGame: "???? ??? ???",
        normalBoard: "??????? ?????",
        flipBoard: "????? ?????",
        setComplete: "??? ???? ???",
        puzzlesCompleted: "???? ???? ????",
        setAccuracy: "??? ?????????",
        trend: "??????",
        verdictDistribution: "???????? ?????",
        topCriticalMoments: "????? ???????? ????????",
        noMajorDrops: "?? ??? ??? ???? ???????? ?????? ???? ?????",
        continuePlan: "????? ???? ????",
        runFixPack: "3-?????? ????? ??? ?????",
        reviewWeakPositions: "?????? ???????? ?? ??????? ????",
        needMoreData: "???? ????? ?? ??? ?? ???????? ???? ?????? ?? ??? ??? 8 ????? ?? ??????? ?? ??? ?? ??? ???? ?????",
        restartSession: "???? ????????? ????",
        backToDashboard: "???????? ?? ?????",
        quickPlaySession: "???? ??? ????",
        dailyResetIn: "????? ???? ???",
        trainingPathLesson: "??????? ?? ???",
        weakQueueCleanup: "?????? ???? ???????",
        cleanupModeLabel: "???????",
        cleanupResult: "??????? ??????",
        activeRepairModeLabel: "?????? ?????",
        fixedRetentionModeLabel: "???????",
        reviewOutcomeFixed: "????? ??? ??",
        reviewOutcomeKeptActive: "?????? ???",
        reviewOutcomeRetainedFixed: "????? ??? ???",
        reviewOutcomeReopenedActive: "??? ?? ??????",
        trendImproving: "???? ??? ??",
        trendDropping: "??? ??? ??",
        trendStable: "?????",
        tierExactMatch: "???? ?????",
        tierBetterThanGame: "??? ?? ?????",
        tierSolid: "?????",
        tierSlightlyWorse: "????? ??",
        tierOffPlan: "????? ?? ????",
        saveSnapshotFullGameSuccess: "???? ??? Analysis Board ??? ??? ????",
        saveSnapshotPositionSuccess: "?? ?????? ?? Analysis Board ??? ??? ????",
        saveSnapshotFailed: "Analysis snapshot ??? ???? ?? ????",
goDeeperTitle: "Target analysis depth ?? 4 ??????",
goDeeperAria: "Target analysis depth ?? 4 ??????",
        stockfishStillLoading: "Stockfish ??? ??? ?? ??? ??",
        gameIsOver: "??? ???? ?? ???? ??",
        playBestMoveOnBoard: "???? ????? move ????? ?? ?????",
        noBestMoveAvailable: "??? best move ?????? ????",
      };
    }
    return {
      quickPlay: "Daily Set",
      noPositions: "No positions found. Add positions in Supabase to begin.",
      puzzle: "Puzzle",
      youAreInShoes: "You are in",
      against: "against",
      moveQuestion: "move",
      howContinue: "How do you continue?",
      playPromptLine:
        "You are in {master}'s shoes against {opponent}. It's move {moveNumber}. How do you continue?",
      preparingReview: "Preparing review...",
      stockfishThinking: "Opponent is thinking...",
      moves: "Moves",
      finishNow: "Finish now",
      resetPosition: "reset position",
      partialAttempt: "Partial attempt: finished early",
      didYouPlayBetter: "Compare with the game line",
      continue: "continue",
      calculating: "calculating...",
      exploreMasterInPosition: "Explore {master}'s continuation from this position.",
      revealGuide:
        "Reveal answers two questions: what {master} played here, and what the engine prefers from this position.",
      hideAnalysis: "Hide analysis",
      showAnalysis: "Show analysis",
      stockfishLoading: "Stockfish loading...",
      eval: "Eval",
      best: "Best",
      loadingShort: "loading...",
      returnToOriginalGame: "return to original game",
      fullGameUnavailable: "Full game unavailable.",
      yourLine: "Your line",
      deleteVariation: "delete variation",
      step: "step",
      targetLineEndsHere: "Your target line ends here. You can explore the rest of the game.",
      first: "first",
      prev: "prev",
      next: "next",
      last: "last",
      nextPuzzle: "next puzzle",
      youLabel: "You",
      stockfishLabel: "Stockfish",
      maiaPrediction: "Maia's prediction",
      maiaPredictionSubtitle: "Human-likely moves for the current position.",
      maiaRating: "Rating",
      maiaInstallRequired: "Install Maia-2 once to see predictions in review.",
      maiaInstall: "Install Maia",
      maiaInstalling: "Installing Maia...",
      maiaLoading: "Maia is thinking...",
      maiaOpeningUnavailable:
        "Maia-2 predictions are hidden in the first 10 plies because this model was trained for post-opening positions.",
      maiaNoMoves: "No legal moves from this position.",
      maiaUnavailable: "Maia prediction is unavailable for this position.",
      maiaRefresh: "Refresh Maia prediction",
      maiaPromote: "Move Maia panel to the top",
      maiaRestore: "Move Stockfish and notation back to the top",
      showMaiaLens: "Show Maia predictions",
      showStockfishLens: "Show Stockfish analysis",
      saveStartPosition: "save: start from position",
      saveFullGame: "save: full game",
      savePositionShort: "save position",
      saveFullGameShort: "save full game",
      saving: "saving...",
      openSaveOptions: "Open save options",
      saveOptionStartPosition: "Start from position (default)",
      saveOptionFullGame: "Get full game",
      normalBoard: "normal board",
      flipBoard: "flip board",
      setComplete: "Set complete",
      puzzlesCompleted: "puzzles completed.",
      setAccuracy: "Set accuracy",
      trend: "Trend",
      verdictDistribution: "Verdict distribution",
      topCriticalMoments: "Top critical moments",
      noMajorDrops: "No major tactical drops detected in this set.",
      continuePlan: "Continue plan",
      runFixPack: "Run 3-position fix pack",
      reviewWeakPositions: "Review weak positions",
      needMoreData:
        "Need more reliable data to build a focus plan. Complete more sets so at least one theme reaches 8 sampled positions.",
      restartSession: "Restart Session",
      backToDashboard: "Back to dashboard",
      quickPlaySession: "Daily Set session",
      dailyResetIn: "Resets in",
      trainingPathLesson: "Mastery Path lesson",
      weakQueueCleanup: "Weak queue cleanup",
      cleanupModeLabel: "Cleanup",
      cleanupResult: "Cleanup result",
      activeRepairModeLabel: "Active repair",
      fixedRetentionModeLabel: "Fixed retention",
      reviewOutcomeFixed: "fixed",
      reviewOutcomeKeptActive: "kept active",
      reviewOutcomeRetainedFixed: "retained fixed",
      reviewOutcomeReopenedActive: "reopened active",
      trendImproving: "improving",
      trendDropping: "dropping",
      trendStable: "stable",
      tierExactMatch: "Exact match",
      tierBetterThanGame: "Better than game",
      tierSolid: "Solid",
      tierSlightlyWorse: "Slightly worse",
      tierOffPlan: "Off-plan",
      saveSnapshotFullGameSuccess: "Full game saved to Analysis Board.",
      saveSnapshotPositionSuccess: "Saved from this position to Analysis Board.",
      saveSnapshotFailed: "Could not save analysis snapshot.",
goDeeperTitle: "Increase target analysis depth by 4",
goDeeperAria: "Increase target analysis depth by 4",
      stockfishStillLoading: "Stockfish is still loading",
      gameIsOver: "Game is over",
      playBestMoveOnBoard: "Play best move on board",
      noBestMoveAvailable: "No best move available",
    };
  }, [locale]);
  const [lessonAttemptPositions, setLessonAttemptPositions] = useState<PositionRow[] | null>(null);
  const [lessonAttemptResolved, setLessonAttemptResolved] = useState(false);
  const [lessonResumeInitialized, setLessonResumeInitialized] = useState(false);
  const [dailySetCountdown, setDailySetCountdown] = useState("00:00:00");
  const positions = useMemo(() => {
    if (!sessionSource?.lessonId) return incomingPositions;
    if (lessonAttemptPositions && lessonAttemptPositions.length > 0) {
      return lessonAttemptPositions;
    }
    return incomingPositions;
  }, [incomingPositions, lessonAttemptPositions, sessionSource?.lessonId]);

  const { analyze } = useQuickPlayStockfish();
  const [phase, setPhase] = useState<Phase>("play");
  const [index, setIndex] = useState(0);
  const [moveRows, setMoveRows] = useState<MoveRow[]>([]);
  const [boardFen, setBoardFen] = useState<string>("");
  const [startEval, setStartEval] = useState<number | null>(null);
  const [endEval, setEndEval] = useState<number | null>(null);
  const [deltaEval, setDeltaEval] = useState<number | null>(null);
  const [masterDeltaEval, setMasterDeltaEval] = useState<number | null>(null);
  const [isLoadingEval, setIsLoadingEval] = useState(false);
  const [autoReveal, setAutoReveal] = useState(defaultQuickPlaySettings.autoPlayMasterLine);
  const [analysisEnabled, setAnalysisEnabled] = useState<boolean>(() =>
    readRevealStockfishVisibilityPreference(),
  );
  const [analysisHasLoadedOnce, setAnalysisHasLoadedOnce] = useState(false);
  const [analysisFrame, setAnalysisFrame] = useState<AnalysisFrame | null>(null);
  const [analysisTargetDepth, setAnalysisTargetDepth] = useState(
    Math.max(18, Math.min(REVEAL_ANALYSIS_MAX_DEPTH, defaultAnalysisEngineSettings.depth)),
  );
  const [analysisTargetDepthByFen, setAnalysisTargetDepthByFen] = useState<
    Record<string, number>
  >({});
  const [fullGameMoves, setFullGameMoves] = useState<FullGameMove[]>([]);
  const [fullGameFens, setFullGameFens] = useState<string[]>([]);
  const [fullGameStartPly, setFullGameStartPly] = useState(0);
  const [fullGameError, setFullGameError] = useState<string | null>(null);
  const [revealContextLoading, setRevealContextLoading] = useState(false);
  const [fullGameCursor, setFullGameCursor] = useState<number | null>(null);
  const [quickPlaySettings, setQuickPlaySettings] = useState<QuickPlaySettings>(
    defaultQuickPlaySettings,
  );
  const [analysisEngineSettings, setAnalysisEngineSettings] =
    useState<AnalysisEngineSettings>(defaultAnalysisEngineSettings);
  const [isMobileAnalysisProfile, setIsMobileAnalysisProfile] = useState(false);
  const [userMoveCount, setUserMoveCount] = useState(0);
  const [enginePendingMove, setEnginePendingMove] = useState(false);
  const [opponentReplySource, setOpponentReplySource] =
    useState<OpponentReplySource>(null);
  const [revealAnalysisLens, setRevealAnalysisLens] =
    useState<RevealAnalysisLens>("stockfish");
  const [maiaRating, setMaiaRating] = useState(MAIA2_DEFAULT_MASTERY_RATING);
  const [maiaPredictionStatus, setMaiaPredictionStatus] =
    useState<MaiaPredictionStatus>("idle");
  const [maiaPredictionMoves, setMaiaPredictionMoves] = useState<
    AnalysisBoardMaiaMove[]
  >([]);
  const [maiaPredictionError, setMaiaPredictionError] = useState<string | null>(
    null,
  );
  const [maiaInstallProgress, setMaiaInstallProgress] =
    useState<Maia2InstallProgress | null>(null);
  const [maiaRefreshNonce, setMaiaRefreshNonce] = useState(0);
  const { requestReply, cancelReply, replyDialog } = useTrainingReply();
  const [branchMode, setBranchMode] = useState(false);
  const [branchBaseFen, setBranchBaseFen] = useState<string | null>(null);
  const [branchMoves, setBranchMoves] = useState<FullGameMove[]>([]);
  const [branchCursor, setBranchCursor] = useState(0);
  const [branchAnchor, setBranchAnchor] = useState<BranchAnchor | null>(null);
  const [branchLineId, setBranchLineId] = useState<string | null>(null);
  const [savedVariations, setSavedVariations] = useState<Record<string, VariationGroup>>({});
  const [userTrialMoves, setUserTrialMoves] = useState<FullGameMove[]>([]);
  const [userTrialInjected, setUserTrialInjected] = useState(false);
  const [userTrialQualityByLineId, setUserTrialQualityByLineId] = useState<
    Record<string, MoveQuality[]>
  >({});
  const [userTrialQualityKeyByLineId, setUserTrialQualityKeyByLineId] = useState<
    Record<string, string>
  >({});
  const [userTrialMoveDetailsByLineId, setUserTrialMoveDetailsByLineId] = useState<
    Record<string, MoveAccuracyDetail[]>
  >({});
  const [ephemeralNotice, setEphemeralNotice] = useState<EphemeralNotice>(null);
  const [promotionRequest, setPromotionRequest] = useState<PromotionRequestState | null>(null);
  const [scoringFailed, setScoringFailed] = useState(false);
  const [summaryScoringPending, setSummaryScoringPending] = useState(false);
  const [summaryEndedEarly, setSummaryEndedEarly] = useState(false);
  const [summarySnapshot, setSummarySnapshot] = useState<QuickPlaySummarySnapshot | null>(null);
  const [summaryCanonicalMasterPending, setSummaryCanonicalMasterPending] = useState(false);
  const [currentPuzzleAccuracy, setCurrentPuzzleAccuracy] = useState<PuzzleAccuracyResult | null>(null);
  const [summaryMasterReferenceEstimate, setSummaryMasterReferenceEstimate] = useState<number | null>(null);
  const [summaryMasterReferenceStatus, setSummaryMasterReferenceStatus] = useState<MasterReferenceStatus>("unavailable");
  const [summaryMasterReferenceUnavailableReason, setSummaryMasterReferenceUnavailableReason] = useState<string | null>(null);
  const [summaryTierOverride, setSummaryTierOverride] = useState<SummaryTier | null>(null);
  const [summaryComparisonMode, setSummaryComparisonMode] = useState<
    "master_relative" | "engine_only"
  >("master_relative");
  const [summaryTerminalOutcome, setSummaryTerminalOutcome] = useState<
    "none" | "user_checkmated" | "opponent_checkmated"
  >("none");
  const [puzzleRecords, setPuzzleRecords] = useState<QuickPlayPuzzleRecord[]>([]);
  const [setSummary, setSetSummary] = useState<QuickPlaySetSummary | null>(null);
  const [lessonCompletionStars, setLessonCompletionStars] = useState<{
    earned: 0 | 1 | 2 | 3;
    best: 0 | 1 | 2 | 3;
  } | null>(null);
  const [focusRecommendation, setFocusRecommendation] = useState<FocusRecommendation | null>(null);
  const [queueCleanupSummary, setQueueCleanupSummary] = useState<{
    attempted: number;
    positive: number;
    negative: number;
    queueMode: WeakQueueMode;
  } | null>(null);
  const [ratingSparringSetScore, setRatingSparringSetScore] =
    useState<RatingSparringSetScore | null>(null);
  const [isXlUp, setIsXlUp] = useState(false);
  const [isResizeHandleViewportUp, setIsResizeHandleViewportUp] = useState(false);
  const [resetsRemaining, setResetsRemaining] = useState(getInitialResetsRemaining);
  const isGuestTrialSession = sessionSource?.mode === "guest_trial";
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [saveScope, setSaveScope] = useState<SaveScope>("position");
  const [saveMenuPosition, setSaveMenuPosition] = useState<SaveMenuPosition | null>(null);
  const [saveSnapshotPending, setSaveSnapshotPending] = useState(false);
  const [resumeRevealPositionId, setResumeRevealPositionId] = useState<string | null>(null);
  const [resumeRevealPayload, setResumeRevealPayload] = useState<LessonRevealResumePayload | null>(
    null,
  );
  const [targetLineShineActive, setTargetLineShineActive] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const boardShellRef = useRef<HTMLDivElement | null>(null);
  const sidePanelRef = useRef<HTMLDivElement | null>(null);
  const saveMenuRef = useRef<HTMLDivElement | null>(null);
  const saveMenuPanelRef = useRef<HTMLDivElement | null>(null);
  const revealNotationRef = useRef<HTMLDivElement | null>(null);
  const firstHighlightedMoveRef = useRef<HTMLElement | null>(null);
  const didAutoScrollRevealRef = useRef(false);
  const chessRef = useRef<Chess>(new Chess());
  const branchChessRef = useRef<Chess | null>(null);
  const userMoveCountRef = useRef(0);
  const branchModeRef = useRef(false);
  const cgRef = useRef<ChessgroundApi | null>(null);
  const phaseRef = useRef<Phase>(phase);
  const setBoardFromChessRef = useRef<((options?: SetBoardFromChessOptions) => void) | undefined>(undefined);
  const handleAfterMoveRef = useRef<(() => Promise<void>) | undefined>(undefined);
  const lastMoveRef = useRef<[Key, Key] | undefined>(undefined);
  const lastWheelStepAtRef = useRef(0);
  const isBusyRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
  const quickPlaySettingsRef = useRef<QuickPlaySettings>(defaultQuickPlaySettings);
  const boardFenRef = useRef("");
  const skipNextBoardConfigSyncRef = useRef(false);
  const lastImperativeBoardFenRef = useRef<string | null>(null);
  const previousBoardFenRef = useRef<string | null>(null);
  const staleRevealScoreExpiresAtRef = useRef(0);
  const branchCursorRef = useRef(0);
  const branchAnchorRef = useRef<BranchAnchor | null>(null);
  const branchBaseFenRef = useRef<string | null>(null);
  const branchMovesRef = useRef<FullGameMove[]>([]);
  const branchLineIdRef = useRef<string | null>(null);
  const notationCursorTransitionRef = useRef(createMainlineNotationCursorTransitionState());
  const userTrialQualityInFlightRef = useRef<Set<string>>(new Set());
  const revealAnalysisCacheRef = useRef<LruCache<string, CachedRevealAnalysis>>(new LruCache(200));
  const reviewSessionRef = useRef(0);
  const reviewFenAnalysisCacheRef = useRef<LruCache<string, AnalysisResult>>(new LruCache(600));
  const reviewLineScoringCacheRef = useRef<LruCache<string, QuickPlayLineScoringResult>>(
    new LruCache(120),
  );
  const reviewLineScoringInFlightRef = useRef<Map<string, Promise<QuickPlayLineScoringResult>>>(
    new Map(),
  );
  const maiaPredictionCacheRef = useRef<LruCache<string, AnalysisBoardMaiaMove[]>>(
    new LruCache(300),
  );
  const reviewAbortControllerRef = useRef<AbortController | null>(null);
  const startEvalCpRef = useRef<number | null>(null);
  const masterDeltaEvalRef = useRef<number | null>(null);
  const userThinkStartedAtRef = useRef<number | null>(null);
  const currentPuzzleThinkTimesRef = useRef<number[]>([]);
  const puzzleTimingByIndexRef = useRef<Map<number, PuzzleTimingRecord>>(new Map());
  const analysisEnabledPreferenceRef = useRef(analysisEnabled);
  const noticeSeqRef = useRef(0);
  const puzzleRecordsRef = useRef<QuickPlayPuzzleRecord[]>([]);
  const summarySnapshotRef = useRef<QuickPlaySummarySnapshot | null>(null);
  const targetLineShineFiredRef = useRef(false);
  const revealLastBoardChangeAtRef = useRef(0);
  const revealAnalysisAbortRef = useRef<AbortController | null>(null);
  const revealAnalysisDebounceRef = useRef<number | null>(null);
  const revealAnalysisTokenRef = useRef(0);
  const maiaPredictionTokenRef = useRef(0);
  const revealContextCacheRef = useRef<Map<string, PositionRevealContextRow>>(new Map());
  const revealContextInFlightRef = useRef<Map<string, Promise<PositionRevealContextRow | null>>>(
    new Map(),
  );
  const revealLoadTokenRef = useRef(0);
  const analysisScoreDisplayRef = useRef<AnalysisDisplayScoreSnapshot | null>(null);
  const evalBarLastPercentRef = useRef(50);
  const lessonResumeHydratedRef = useRef<string | null>(null);
  const lessonAttemptHydratedRef = useRef<string | null>(null);
  const pendingHydratedResetsRemainingRef = useRef<number | null>(null);
  const activeUserTrialDivergencePreviewRef = useRef<UserTrialDivergencePreview | null>(null);
  const saveSnapshotInFlightRef = useRef(false);
  const masterAccuracyTraceEnabledRef = useRef(false);
  const masterAccuracyTraceDedupRef = useRef<Set<string>>(new Set());
  const {
    boardShellStyle: resizableBoardShellStyle,
    showResizeHandle: showBoardResizeHandle,
    isResizing: isBoardResizing,
    onResizeHandlePointerDown: handleBoardResizePointerDown,
  } = useBoardResize({
    enabled: isResizeHandleViewportUp,
    boardElementRef: boardRef,
  });
  useChessgroundLayoutSync({ boardRef, cgRef });

  useEffect(() => {
    setMaiaRating(resolveDefaultMaiaPredictionRating(sessionSource));
  }, [sessionSource]);

  const recordNotationCursorTransition = useCallback(
    (
      reason: NotationCursorTransitionReason,
      params: {
        mode: "mainline" | "variation";
        anchorPly?: number | null;
        lineId?: string | null;
        cursor?: number;
        lineLength?: number;
      },
    ) => {
      notationCursorTransitionRef.current = resolveNotationCursorTransition(
        notationCursorTransitionRef.current,
        {
          reason,
          mode: params.mode,
          anchorPly: params.anchorPly,
          lineId: params.lineId,
          cursor: params.cursor,
          lineLength: params.lineLength,
        },
      );
      return notationCursorTransitionRef.current;
    },
    [],
  );

  const transitionNotationToMainline = useCallback(
    (
      reason: Extract<
        NotationCursorTransitionReason,
        "mainline" | "return_to_mainline" | "resume_after_bfcache"
      >,
      options?: { clearBranchContext?: boolean },
    ) => {
      recordNotationCursorTransition(reason, { mode: "mainline" });
      branchModeRef.current = false;
      setBranchMode(false);
      branchChessRef.current = null;
      setBranchCursor((prev) => (prev === 0 ? prev : 0));
      branchCursorRef.current = 0;

      const clearBranchContext = options?.clearBranchContext ?? true;
      if (!clearBranchContext) return;
      branchBaseFenRef.current = null;
      branchMovesRef.current = [];
      branchAnchorRef.current = null;
      branchLineIdRef.current = null;
      setBranchBaseFen((prev) => (prev === null ? prev : null));
      setBranchMoves((prev) => (prev.length === 0 ? prev : []));
      setBranchAnchor((prev) => (prev === null ? prev : null));
      setBranchLineId((prev) => (prev === null ? prev : null));
    },
    [recordNotationCursorTransition],
  );

  const recordVariationNotationCursor = useCallback(
    (params: {
      reason?: Extract<NotationCursorTransitionReason, "variation" | "resume_after_bfcache">;
      anchor: BranchAnchor;
      lineId: string | null;
      cursor: number;
      lineLength: number;
    }) => {
      return recordNotationCursorTransition(params.reason ?? "variation", {
        mode: "variation",
        anchorPly: params.anchor.ply,
        lineId: params.lineId,
        cursor: params.cursor,
        lineLength: params.lineLength,
      });
    },
    [recordNotationCursorTransition],
  );

  const cancelRevealAnalysisWork = useCallback(() => {
    if (revealAnalysisDebounceRef.current !== null) {
      window.clearTimeout(revealAnalysisDebounceRef.current);
      revealAnalysisDebounceRef.current = null;
    }
    revealAnalysisAbortRef.current?.abort();
    revealAnalysisAbortRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cancelRevealAnalysisWork();
    };
  }, [cancelRevealAnalysisWork]);

  useEffect(() => {
    const liveFen = boardFenRef.current;
    if (!analysisFrame || analysisFrame.fen !== liveFen) return;
    const previous = analysisScoreDisplayRef.current;
    analysisScoreDisplayRef.current = {
      fen: liveFen,
      previousFen: previousBoardFenRef.current,
      score:
        analysisFrame.scoreCp !== null && analysisFrame.scoreCp !== undefined
          ? analysisFrame.scoreCp
          : previous?.score ?? null,
      depth: analysisFrame.depth ?? previous?.depth ?? null,
      mateIn: analysisFrame.mateIn,
      multiPv: analysisFrame.multiPv.length > 0 ? analysisFrame.multiPv : previous?.multiPv ?? [],
    };
  }, [analysisFrame, boardFen]);

  useEffect(() => {
    masterAccuracyTraceEnabledRef.current =
      process.env.NODE_ENV !== "production" && readMasterAccuracyTraceEnabled();
  }, []);

  useEffect(() => {
    startAudioUnlockTracking();
    const stopAudioWarmup = warmAudioContextOnFirstGesture(audioRef);
    return () => {
      stopAudioWarmup();
      closeUnlockedAudioContext(audioRef);
    };
  }, []);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    if (!lessonId) {
      lessonAttemptHydratedRef.current = null;
      setLessonAttemptPositions(null);
      setLessonAttemptResolved(true);
      setLessonResumeInitialized(true);
      return;
    }

    if (lessonAttemptHydratedRef.current === lessonId) return;
    lessonAttemptHydratedRef.current = lessonId;
    setLessonAttemptResolved(false);
    setLessonResumeInitialized(false);

    const shouldResetFromEscape = consumeLessonEscapeReset(lessonId);
    if (shouldResetFromEscape) {
      clearLessonContinuitySnapshots(lessonId);
      pendingHydratedResetsRemainingRef.current = null;
      setResumeRevealPositionId(null);
      setResumeRevealPayload(null);
      setPhase("play");
      setIndex(0);
      setResetsRemaining(getInitialResetsRemaining());
      const hydratedAttempt = hydrateLessonAttemptState({
        lessonId,
        incomingPositions,
        resetCurrentAttempt: true,
      });
      setLessonAttemptPositions(hydratedAttempt.positions);
      setLessonAttemptResolved(true);
      setLessonResumeInitialized(true);
      return;
    }
    const hydratedAttempt = hydrateLessonAttemptState({
      lessonId,
      incomingPositions,
      resetCurrentAttempt: false,
    });
    setLessonAttemptPositions(hydratedAttempt.positions);
    setLessonAttemptResolved(true);
  }, [incomingPositions, sessionSource?.lessonId]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    if (!lessonId) {
      lessonResumeHydratedRef.current = null;
      pendingHydratedResetsRemainingRef.current = null;
      setLessonResumeInitialized(true);
      return;
    }
    if (!lessonAttemptResolved) return;
    if (lessonResumeHydratedRef.current === lessonId) return;
    lessonResumeHydratedRef.current = lessonId;
    const snapshot = readLessonResumeSnapshot(lessonId);
    if (!snapshot) {
      setLessonResumeInitialized(true);
      return;
    }
    const indexFromPositionId = positions.findIndex(
      (entry) => entry.id === snapshot.positionId,
    );
    const fallbackIndex = Math.max(0, Math.min(snapshot.index, positions.length - 1));
    const nextIndex = indexFromPositionId >= 0 ? indexFromPositionId : fallbackIndex;
    const previousScores = readLessonAttemptSnapshot(lessonId)?.scores ?? [];
    const through = snapshot.phase === "reveal" ? nextIndex + 1 : nextIndex;
    const restored = previousScores.filter((score) => score.puzzleIndex <= through &&
      positions[score.puzzleIndex - 1]?.id === score.positionId);
    // An old snapshot may lack scores. Return to the first unscored board
    // rather than claiming completion from a partial set.
    const missing = positions.findIndex((_, i) => i < through &&
      !restored.some((score) => score.puzzleIndex === i + 1));
    if (missing >= 0) {
      setPuzzleRecords(restored.filter((score) => score.puzzleIndex <= missing));
      setIndex(missing);
      setLessonResumeInitialized(true);
      return;
    }
    setPuzzleRecords(restored);
    setIndex(nextIndex);
    const resetCounterSnapshot = readLessonResetCounterSnapshot(lessonId);
    const hydratedResetsRemaining =
      resetCounterSnapshot && resetCounterSnapshot.positionId === snapshot.positionId
        ? resetCounterSnapshot.resetsRemaining
        : snapshot.resetsRemaining;
    pendingHydratedResetsRemainingRef.current = hydratedResetsRemaining;
    setResetsRemaining(hydratedResetsRemaining);
    if (snapshot.phase === "reveal") {
      setResumeRevealPositionId((prev) =>
        prev === snapshot.positionId ? prev : snapshot.positionId,
      );
      const revealPayload = readLessonRevealResumePayload(lessonId);
      if (revealPayload && revealPayload.positionId === snapshot.positionId) {
        setResumeRevealPayload((prev) => {
          if (
            prev &&
            prev.lessonId === revealPayload.lessonId &&
            prev.positionId === revealPayload.positionId &&
            prev.index === revealPayload.index &&
            areVariationSequencesEqual(
              toVariationMoves(prev.userTrialMoves),
              toVariationMoves(revealPayload.userTrialMoves),
            )
          ) {
            return prev;
          }
          return revealPayload;
        });
      }
    }
    setLessonResumeInitialized(true);
  }, [lessonAttemptResolved, positions, sessionSource?.lessonId]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    if (!lessonId) return;
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      if (phaseRef.current === "reveal") {
        if (branchModeRef.current) {
          recordNotationCursorTransition("resume_after_bfcache", {
            mode: "variation",
            anchorPly: branchAnchor?.ply ?? null,
            lineId: branchLineId,
            cursor: branchCursorRef.current,
            lineLength: branchMoves.length,
          });
          if (branchChessRef.current) {
            setBoardFen(branchChessRef.current.fen());
          }
        } else {
          transitionNotationToMainline("resume_after_bfcache", { clearBranchContext: false });
        }
      }
      if (consumeLessonEscapeReset(lessonId)) {
        window.location.reload();
        return;
      }
      const snapshot = readLessonResumeSnapshot(lessonId);
      if (!snapshot || snapshot.phase !== "reveal") return;
      setResumeRevealPositionId(snapshot.positionId);
      const revealPayload = readLessonRevealResumePayload(lessonId);
      if (revealPayload && revealPayload.positionId === snapshot.positionId) {
        setResumeRevealPayload((prev) => {
          if (
            prev &&
            prev.lessonId === revealPayload.lessonId &&
            prev.positionId === revealPayload.positionId &&
            prev.index === revealPayload.index &&
            areVariationSequencesEqual(
              toVariationMoves(prev.userTrialMoves),
              toVariationMoves(revealPayload.userTrialMoves),
            )
          ) {
            return prev;
          }
          return revealPayload;
        });
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [
    branchAnchor,
    branchLineId,
    branchMoves.length,
    recordNotationCursorTransition,
    sessionSource?.lessonId,
    transitionNotationToMainline,
  ]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    const activePosition = positions[index];
    if (!lessonId || !activePosition?.id) return;
    if (!lessonResumeInitialized) return;
    if (phase === "done") {
      clearLessonContinuitySnapshots(lessonId);
      return;
    }
    const keepRevealPhaseWhileResuming = resumeRevealPositionId === activePosition.id;
    const previousSnapshot = readLessonResumeSnapshot(lessonId);
    const keepRevealPhaseFromPreviousSnapshot =
      previousSnapshot?.positionId === activePosition.id &&
      previousSnapshot.phase === "reveal";
    syncQuickPlayLessonResumeSnapshot({
      lessonId,
      positionId: activePosition.id,
      index,
      phase,
      resetsRemaining,
      initialized: lessonResumeInitialized,
      persistRevealPhase:
        keepRevealPhaseWhileResuming || keepRevealPhaseFromPreviousSnapshot,
    });
  }, [
    index,
    lessonResumeInitialized,
    phase,
    positions,
    resetsRemaining,
    resumeRevealPositionId,
    sessionSource?.lessonId,
  ]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    const activePosition = positions[index];
    syncQuickPlayLessonResetCounterSnapshot({
      lessonId,
      positionId: activePosition?.id ?? null,
      phase,
      resetsRemaining,
      initialized: lessonResumeInitialized,
    });
  }, [index, lessonResumeInitialized, phase, positions, resetsRemaining, sessionSource?.lessonId]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    const activePosition = positions[index];
    syncQuickPlayLessonRevealPayload({
      lessonId,
      positionId: activePosition?.id ?? null,
      index,
      phase,
      userTrialMoves,
      initialized: lessonResumeInitialized,
    });
  }, [index, lessonResumeInitialized, phase, positions, sessionSource?.lessonId, userTrialMoves]);

  const playMoveSound = useCallback((type: MoveSoundType) => {
    try {
      const ctx = getUnlockedAudioContext(audioRef);
      if (!ctx) return;
      playChessMoveSound(ctx, type);
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.debug("[quick-play] move sound failed", error);
      }
    }
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    if (!lessonId) return;
    if (phase === "done") return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [phase, sessionSource?.lessonId]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    if (!lessonId) return;
    const handlePageHide = () => {
      if (phaseRef.current === "done") return;
      markLessonEscapeReset(lessonId);
      clearLessonContinuitySnapshots(lessonId);
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, [sessionSource?.lessonId]);

  useEffect(() => {
    const lessonId = sessionSource?.lessonId ?? null;
    if (!lessonId) return;
    return () => {
      if (phaseRef.current === "done") return;
      markLessonEscapeReset(lessonId);
      clearLessonContinuitySnapshots(lessonId);
    };
  }, [sessionSource?.lessonId]);

  useEffect(() => {
    return () => {
      reviewAbortControllerRef.current?.abort();
      reviewAbortControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (phase === "play" || phase === "summary") return;
    reviewAbortControllerRef.current?.abort();
  }, [phase]);

  useEffect(() => {
    if (boardFenRef.current !== boardFen) {
      previousBoardFenRef.current = boardFenRef.current || null;
      boardFenRef.current = boardFen;
      staleRevealScoreExpiresAtRef.current = performance.now() + 900;
    }
  }, [boardFen]);

  useEffect(() => {
    if (phase !== "reveal") return;
    revealLastBoardChangeAtRef.current = Date.now();
  }, [boardFen, phase]);

  useEffect(() => {
    if (!targetLineShineActive) return;
    const timeoutId = window.setTimeout(() => {
      setTargetLineShineActive(false);
    }, 560);
    return () => window.clearTimeout(timeoutId);
  }, [targetLineShineActive]);

  useEffect(() => {
    if (!saveMenuOpen) {
      setSaveMenuPosition(null);
      return;
    }

    const updateSaveMenuPosition = () => {
      const anchor = saveMenuRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const menuWidth = 192;
      const estimatedMenuHeight = 84;
      const gap = 6;
      const margin = 8;
      const availableBelow = window.innerHeight - rect.bottom;
      const availableAbove = rect.top;
      const openUpward = availableBelow < estimatedMenuHeight + gap && availableAbove > availableBelow;

      const rawTop = openUpward
        ? rect.top - estimatedMenuHeight - gap
        : rect.bottom + gap;
      const top = Math.max(margin, Math.min(window.innerHeight - estimatedMenuHeight - margin, rawTop));
      const rawLeft = rect.right - menuWidth;
      const left = Math.max(margin, Math.min(window.innerWidth - menuWidth - margin, rawLeft));

      setSaveMenuPosition({
        top,
        left,
        width: menuWidth,
      });
    };

    updateSaveMenuPosition();
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (saveMenuRef.current?.contains(target)) return;
      if (saveMenuPanelRef.current?.contains(target)) return;
      setSaveMenuOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSaveMenuOpen(false);
      }
    };
    const handleReposition = () => {
      updateSaveMenuPosition();
    };

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [saveMenuOpen]);

  useEffect(() => {
    if (phase !== "reveal" && saveMenuOpen) {
      setSaveMenuOpen(false);
      setSaveMenuPosition(null);
    }
  }, [phase, saveMenuOpen]);

  useEffect(() => {
    branchModeRef.current = branchMode;
  }, [branchMode]);

  useEffect(() => {
    userMoveCountRef.current = userMoveCount;
  }, [userMoveCount]);

  useEffect(() => {
    analysisEnabledPreferenceRef.current = analysisEnabled;
    writeRevealStockfishVisibilityPreference(analysisEnabled);
  }, [analysisEnabled]);

  useEffect(() => {
    if (!ephemeralNotice) return;
    const remainingMs = ephemeralNotice.expiresAt - Date.now();
    if (remainingMs <= 0) {
      setEphemeralNotice(null);
      return;
    }
    const timer = setTimeout(() => {
      setEphemeralNotice((prev) => (prev?.id === ephemeralNotice.id ? null : prev));
    }, remainingMs);
    return () => clearTimeout(timer);
  }, [ephemeralNotice]);

  useEffect(() => {
    branchCursorRef.current = branchCursor;
  }, [branchCursor]);

  useEffect(() => {
    branchAnchorRef.current = branchAnchor;
  }, [branchAnchor]);

  useEffect(() => {
    branchBaseFenRef.current = branchBaseFen;
  }, [branchBaseFen]);

  useEffect(() => {
    branchMovesRef.current = branchMoves;
  }, [branchMoves]);

  useEffect(() => {
    branchLineIdRef.current = branchLineId;
  }, [branchLineId]);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (!branchMode || !branchAnchor) return;
    recordVariationNotationCursor({
      anchor: branchAnchor,
      lineId: branchLineId,
      cursor: branchCursor,
      lineLength: branchMoves.length,
    });
  }, [
    branchAnchor,
    branchCursor,
    branchLineId,
    branchMode,
    branchMoves.length,
    phase,
    recordVariationNotationCursor,
  ]);

  useEffect(() => {
    puzzleRecordsRef.current = puzzleRecords;
    const lessonId = sessionSource?.lessonId;
    if (!lessonId || !puzzleRecords.length || !lessonResumeInitialized) return;
    const attempt = readLessonAttemptSnapshot(lessonId);
    if (attempt && puzzleRecords.every((row) => attempt.positions[row.puzzleIndex - 1]?.id === row.positionId)) {
      writeLessonAttemptSnapshot({ ...attempt, scores: puzzleRecords, savedAt: Date.now() });
    }
  }, [puzzleRecords, sessionSource?.lessonId, lessonResumeInitialized]);

  useEffect(() => {
    if (!branchAnchor || !branchBaseFen || !branchLineId) return;
    if (!branchMoves.length) return;
    if (!validateVariation(branchBaseFen, toVariationMoves(branchMoves))) return;
    const key = anchorKey(branchAnchor);
    setSavedVariations((prev) => {
      const existingGroup = prev[key];
      const existingLines = existingGroup?.lines ?? [];
      const idx = existingLines.findIndex((line) => line.id === branchLineId);
      const duplicateIdx = existingLines.findIndex((line) =>
        areVariationSequencesEqual(toVariationMoves(line.moves), toVariationMoves(branchMoves)),
      );

      let nextLines: VariationLine[];
      if (duplicateIdx !== -1 && duplicateIdx !== idx) {
        const duplicate = existingLines[duplicateIdx];
        if (!duplicate) return prev;
        nextLines = [...existingLines];
        nextLines[duplicateIdx] = {
          ...duplicate,
          moves: branchMoves,
          kind: duplicate.kind ?? "analysis",
        };
      } else if (idx === -1) {
        nextLines = [...existingLines, { id: branchLineId, moves: branchMoves, kind: "analysis" }];
      } else {
        nextLines = [...existingLines];
        nextLines[idx] = { ...nextLines[idx], moves: branchMoves, kind: nextLines[idx].kind ?? "analysis" };
      }

      const nextGroup: VariationGroup = {
        anchor: branchAnchor,
        baseFen: branchBaseFen,
        lines: nextLines,
      };

      if (
        existingGroup &&
        existingGroup.baseFen === nextGroup.baseFen &&
        existingGroup.anchor.ply === nextGroup.anchor.ply &&
        existingGroup.anchor.section === nextGroup.anchor.section &&
        areVariationLinesEquivalent(existingGroup.lines, nextGroup.lines)
      ) {
        return prev;
      }

      return {
        ...prev,
        [key]: nextGroup,
      };
    });
  }, [branchAnchor, branchBaseFen, branchMoves, branchLineId]);

  useEffect(() => {
    const syncSettings = () => {
      const next = readQuickPlaySettings();
      quickPlaySettingsRef.current = next;
      setQuickPlaySettings(next);
    };
    syncSettings();
    window.addEventListener("quick-play-settings-change", syncSettings);
    window.addEventListener("storage", syncSettings);
    return () => {
      window.removeEventListener("quick-play-settings-change", syncSettings);
      window.removeEventListener("storage", syncSettings);
    };
  }, []);

  useEffect(() => {
    const syncSettings = () => {
      setAnalysisEngineSettings(readAnalysisEngineSettings());
    };
    syncSettings();
    window.addEventListener("analysis-engine-settings-change", syncSettings);
    window.addEventListener("storage", syncSettings);
    return () => {
      window.removeEventListener("analysis-engine-settings-change", syncSettings);
      window.removeEventListener("storage", syncSettings);
    };
  }, []);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 900px)");
    const coarsePointerQuery = window.matchMedia("(pointer: coarse)");
    const syncMobileProfile = () => {
      setIsMobileAnalysisProfile(resolveIsMobileAnalysisProfile(window));
    };
    syncMobileProfile();
    mobileQuery.addEventListener("change", syncMobileProfile);
    coarsePointerQuery.addEventListener("change", syncMobileProfile);
    return () => {
      mobileQuery.removeEventListener("change", syncMobileProfile);
      coarsePointerQuery.removeEventListener("change", syncMobileProfile);
    };
  }, []);

  const position = positions[index];
  const playerColor = position?.player_color ?? "white";
  const masterColor = playerColor;
  const opponentColor: PlayerColor = masterColor === "white" ? "black" : "white";
  const opponentResponderLabel =
    opponentReplySource === "stockfish" ? "Stockfish" :
      opponentReplySource === "maia2" ? "Maia" :
        opponentReplySource === "historical" ? "Game reply" : "Opponent";
  const opponentName = position?.opponent_name ?? opponentResponderLabel;
  const masterName = position?.master_name ?? "Master";
  const masterDisplayName = useMemo(() => toNaturalDisplayName(masterName), [masterName]);
  const gameReferenceDisplayName = masterDisplayName;
  const gameReferenceComparisonName = masterDisplayName;
  const opponentDisplayName = useMemo(() => toNaturalDisplayName(opponentName), [opponentName]);
  const trainingSideName = useMemo(() => toShortDisplayName(masterName), [masterName]);
  const playPromptMoveNumber = useMemo(
    () => fullMoveNumberFromFen(boardFen || position?.fen || START_FEN),
    [boardFen, position?.fen],
  );
  const inlineAnnotationsByPly = useMemo(() => {
    const map = new Map<number, string>();
    if (!position) return map;
    position.master_line.forEach((move, idx) => {
      const note = move.annotation?.trim();
      if (!note) return;
      map.set(fullGameStartPly + idx + 1, note);
    });
    return map;
  }, [position, fullGameStartPly]);
  // Keep generated observations separate from authored annotations and exports.
  const revealNotes = useMemo(() => {
    if (inlineAnnotationsByPly.size || !position || locale !== "en" || phase !== "reveal") {
      return inlineAnnotationsByPly;
    }
    const startFen = fullGameFens[fullGameStartPly];
    if (!startFen || startFen.split(" ").slice(0, 4).join(" ") !== position.fen.split(" ").slice(0, 4).join(" ")) {
      return inlineAnnotationsByPly;
    }
    const continuation = fullGameMoves.slice(fullGameStartPly, fullGameStartPly + position.master_line.length)
      .map(move => ({ uci: move.from + move.to + (move.promotion ?? "") }));
    const note = firstLineObservation(startFen, continuation);
    return note ? new Map([[fullGameStartPly + note.index + 1, note.text]]) : inlineAnnotationsByPly;
  }, [inlineAnnotationsByPly, position, fullGameFens, fullGameMoves, fullGameStartPly, locale, phase]);
  const puzzleLabel = `${quickPlayText.puzzle} ${index + 1} / ${positions.length}`;
  const playPromptSegments = useMemo(
    () =>
      buildQuickPlayPromptSegments({
        locale,
        masterName: masterDisplayName,
        opponentName: opponentDisplayName,
        moveNumber: playPromptMoveNumber,
      }),
    [locale, masterDisplayName, opponentDisplayName, playPromptMoveNumber],
  );
  const boardLegendEntries = useMemo(
    () =>
      buildQuickPlayLegendEntries({
        revealMode: phase === "reveal",
        masterColor,
        opponentColor,
        masterName,
        opponentName,
        youLabel: quickPlayText.youLabel,
        stockfishLabel: opponentResponderLabel,
      }),
    [
      phase,
      masterColor,
      opponentColor,
      masterName,
      opponentName,
      opponentResponderLabel,
      quickPlayText.youLabel,
    ],
  );
  const masterLineLength = position?.master_line.length ?? 0;
  const answerEndPly = fullGameStartPly + masterLineLength;
  const highlightStartPly = fullGameStartPly + 1;
  const hasAnswerSegment = masterLineLength > 0;
  const highlightEndPly = hasAnswerSegment ? answerEndPly : fullGameStartPly;
  const requiredUserMoves = Math.max(1, quickPlaySettings.requiredUserMovesDefault || MAX_FULL_MOVES);
  const resolvedAnalysisEngineSettings = useMemo(
    () =>
      resolveAnalysisEngineSettings(
        analysisEngineSettings,
        isMobileAnalysisProfile,
      ),
    [analysisEngineSettings, isMobileAnalysisProfile],
  );
  const evalDepth = resolvedAnalysisEngineSettings.depth;
  const evalMoveTimeMs = resolvedAnalysisEngineSettings.moveTimeMs;
  const evalMultiPv = resolvedAnalysisEngineSettings.multiPv;
  const opponentMoveDepth = quickPlaySettings.analysisDepth;
  const opponentMoveTimeMs = quickPlaySettings.analysisMoveTimeMs;
  const reviewDepth = resolvedAnalysisEngineSettings.computerReviewDepth;
  const reviewMoveTimeMs = resolvedAnalysisEngineSettings.moveTimeMs;
  const maiaWarmupFen = positions[0]?.fen ?? position?.fen ?? null;
  const maiaWarmupRatings = resolveMaia2ReplyRatings({
    sessionSource,
    opponentColor,
    playerColor,
  });
  const maiaWarmupSessionKey =
    sessionSource?.setId ?? sessionSource?.lessonId ?? sessionSource?.mode ?? "quick-play";
  const revealBaselineTargetDepth = useMemo(
    () => Math.max(18, evalDepth),
    [evalDepth],
  );
  const analysisTargetDepthForCurrentFen = useMemo(() => {
    const override = analysisTargetDepthByFen[boardFen];
    return Math.max(
      revealBaselineTargetDepth,
      Math.min(REVEAL_ANALYSIS_MAX_DEPTH, override ?? analysisTargetDepth),
    );
  }, [analysisTargetDepth, analysisTargetDepthByFen, boardFen, revealBaselineTargetDepth]);

  useEffect(() => {
    setAnalysisTargetDepth((prev) =>
      prev < revealBaselineTargetDepth ? revealBaselineTargetDepth : prev,
    );
  }, [revealBaselineTargetDepth]);

  useEffect(() => {
    if (!maiaWarmupFen) return;
    return scheduleInstalledMaia2Warmup(
      {
        fen: maiaWarmupFen,
        eloSelf: maiaWarmupRatings.eloSelf,
        eloOppo: maiaWarmupRatings.eloOppo,
      },
      (error) => {
        if (process.env.NODE_ENV !== "production") {
          console.debug("[quick-play] Maia-2 session warmup failed", error);
        }
      },
    );
  }, [
    maiaWarmupFen,
    maiaWarmupRatings.eloOppo,
    maiaWarmupRatings.eloSelf,
    maiaWarmupSessionKey,
  ]);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (!hasAnswerSegment) return;
    if (fullGameCursor === null) return;
    if (fullGameCursor < answerEndPly) return;
    if (targetLineShineFiredRef.current) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      targetLineShineFiredRef.current = true;
      return;
    }
    targetLineShineFiredRef.current = true;
    setTargetLineShineActive(true);
  }, [phase, hasAnswerSegment, fullGameCursor, answerEndPly]);
  const userTrialQualityConfigKey = `review:${reviewDepth}:${reviewMoveTimeMs}`;
  const moveDepth = opponentMoveDepth;
  const moveMoveTimeMs = opponentMoveTimeMs;
  const boardOrientation: PlayerColor = quickPlaySettings.boardFlipped
    ? oppositeColor(playerColor)
    : playerColor;
  const masterLineUci = useMemo(
    () => (position?.master_line ?? []).map((move) => move.uci?.trim().toLowerCase() ?? ""),
    [position],
  );
  const revealAnalysisCacheKey = useCallback(
    (fen: string, depth: number, movetimeMs: number, multiPv: number) =>
      `${stableHash(fen)}|d${depth}|t${movetimeMs}|m${multiPv}`,
    [],
  );

  const fetchRevealContext = useCallback(
    async (positionId: string): Promise<PositionRevealContextRow | null> => {
      const normalizedId = positionId.trim();
      if (!normalizedId) return null;
      if (isLocalPgnTrainingPositionId(normalizedId)) return null;

      const cached = revealContextCacheRef.current.get(normalizedId);
      if (cached) return cached;

      const inFlight = revealContextInFlightRef.current.get(normalizedId);
      if (inFlight) return inFlight;

      const task = (async () => {
        try {
          let context: PositionRevealContextRow | null;
          try {
            context = await loadPositionReveal(normalizedId);
          } catch (error) {
            if (!(error instanceof ApiClientError)) throw error;
            console.warn(
              "[quick-play] failed to fetch reveal context",
              error.message,
            );
            return null;
          }
          if (!context) return null;

          revealContextCacheRef.current.set(normalizedId, context);
          return context;
        } finally {
          revealContextInFlightRef.current.delete(normalizedId);
        }
      })();

      revealContextInFlightRef.current.set(normalizedId, task);
      return task;
    },
    [],
  );

  const getForcedMasterReplyUci = useCallback(
    (chess: Chess): string | null => {
      if (!masterLineUci.length) return null;
      const history = chess.history({ verbose: true }) as Move[];
      if (!history.length) return null;
      if (history.length >= masterLineUci.length) return null;
      for (let i = 0; i < history.length; i += 1) {
        const played = history[i];
        const expected = masterLineUci[i];
        if (!played || !expected) return null;
        const playedUci = `${played.from}${played.to}${played.promotion ?? ""}`.toLowerCase();
        if (playedUci !== expected) return null;
      }
      return masterLineUci[history.length] ?? null;
    },
    [masterLineUci],
  );

  const computeMasterDeltaFromStart = useCallback(
    async (startCp: number, signal?: AbortSignal): Promise<number | null> => {
      return computeQuickPlayMasterDeltaFromStart({
        analyze,
        startCp,
        position,
        currentHistoryLength: chessRef.current.history().length,
        playerColor,
        reviewDepth,
        reviewMoveTimeMs,
        signal,
      });
    },
    [analyze, playerColor, position, reviewDepth, reviewMoveTimeMs],
  );

  const getTurnColor = useCallback(() => {
    if (phaseRef.current === "reveal") {
      if (branchModeRef.current && branchChessRef.current) {
        return branchChessRef.current.turn() === "w" ? "white" : "black";
      }
      return turnFromFen(boardFenRef.current) === "w" ? "white" : "black";
    }
    return chessRef.current.turn() === "w" ? "white" : "black";
  }, []);

  const clearBoardShapes = useCallback(() => {
    cgRef.current?.setShapes([]);
    cgRef.current?.setAutoShapes([]);
  }, []);

  const setBoardFromChess = useCallback((options?: SetBoardFromChessOptions) => {
    const inBranch = phaseRef.current === "reveal" && branchModeRef.current && branchChessRef.current;
    const phaseValue = phaseRef.current;
    let activeChess: Chess | null = inBranch ? branchChessRef.current : chessRef.current;
    if (!inBranch && phaseValue === "reveal") {
      try {
        const revealChess = new Chess();
        revealChess.load(boardFenRef.current);
        activeChess = revealChess;
      } catch {
        activeChess = chessRef.current;
      }
    }
    if (!activeChess) return;
    const fen = activeChess.fen();
    const lastMove = lastMoveRef.current ?? undefined;
    const canMovePlay =
      phaseValue === "play" &&
      !options?.lockInteraction &&
      !isBusyRef.current &&
      ((chessRef.current.turn() === "w" && playerColor === "white") ||
        (chessRef.current.turn() === "b" && playerColor === "black"));
    const canMoveBranch = phaseValue === "reveal" && !options?.lockInteraction;
    const canMove = canMovePlay || canMoveBranch;
    const turnColor = activeChess.turn() === "w" ? "white" : "black";
    const movableDests = options?.lockInteraction
      ? new Map()
      : canMovePlay
        ? toDests(chessRef.current)
        : canMoveBranch
          ? toDests(activeChess)
          : new Map();
    const syncUiState = () => {
      if (phaseValue === "play") {
        const history = chessRef.current.history({ verbose: true }) as Move[];
        setMoveRows(buildMoveRows(history));
      }
      setBoardFen(fen);
    };
    if (options?.deferUi) {
      startTransition(syncUiState);
    } else {
      syncUiState();
    }
    if (cgRef.current) {
      if (phaseValue === "play") {
        clearBoardShapes();
      }
      cgRef.current.set({
        fen,
        orientation: boardOrientation,
        turnColor,
        blockTouchScroll: true,
        trustAllEvents: false,
        drawable: quickPlayDrawableConfig(phaseValue === "play"),
        movable: {
          free: false,
          color: canMove ? (canMovePlay ? playerColor : turnColor) : undefined,
          dests: movableDests,
          showDests: !options?.lockInteraction,
        },
        premovable: { enabled: false },
        draggable: {
          enabled: canMove,
          distance: 3,
          autoDistance: true,
          showGhost: true,
        },
        selectable: { enabled: canMove },
        lastMove,
      });
      if (options?.skipConfigSync !== false) {
        skipNextBoardConfigSyncRef.current = true;
        lastImperativeBoardFenRef.current = fen;
      } else {
        skipNextBoardConfigSyncRef.current = false;
        lastImperativeBoardFenRef.current = null;
      }
    }
  }, [boardOrientation, clearBoardShapes, playerColor]);

  const getExpectedMainlineMove = useCallback((): FullGameMove | null => {
    if (phaseRef.current !== "reveal") return null;
    if (fullGameCursor === null || !fullGameFens.length) return null;
    const move = fullGameMoves[fullGameCursor];
    return move ?? null;
  }, [
    fullGameCursor,
    fullGameFens.length,
    fullGameMoves,
  ]);

  const lockBoard = useCallback(() => {
    if (!cgRef.current) return;
    cgRef.current.set({
      blockTouchScroll: true,
      trustAllEvents: false,
      movable: { free: false, color: undefined, dests: new Map(), showDests: false },
      premovable: { enabled: false },
      draggable: {
        enabled: false,
        distance: 3,
        autoDistance: true,
        showGhost: true,
      },
      selectable: { enabled: false },
    });
  }, []);

  const syncRevealBoardImmediate = useCallback(
    (fen: string, move?: FullGameMove) => {
      previousBoardFenRef.current = boardFenRef.current || null;
      boardFenRef.current = fen;
      staleRevealScoreExpiresAtRef.current = performance.now() + 900;
      const nextLastMove = move ? ([move.from as Key, move.to as Key] as [Key, Key]) : undefined;
      lastMoveRef.current = nextLastMove;
      if (!cgRef.current) return;
      const chess = new Chess();
      chess.load(fen);
      const turnColor = chess.turn() === "w" ? "white" : "black";
      cgRef.current.set({
        fen,
        orientation: boardOrientation,
        turnColor,
        blockTouchScroll: true,
        trustAllEvents: false,
        movable: {
          free: false,
          color: turnColor,
          dests: toDests(chess) as Map<Key, Key[]>,
          showDests: true,
        },
        premovable: { enabled: false },
        draggable: {
          enabled: true,
          distance: 3,
          autoDistance: true,
          showGhost: true,
        },
        selectable: { enabled: true },
        lastMove: nextLastMove,
      });
    },
    [boardOrientation],
  );

  const openVariationLine = useCallback(
    (
      anchor: BranchAnchor,
      lineId: string,
      cursor: number,
      sourceOverride?: { moves: FullGameMove[]; baseFen: string },
    ) => {
      const key = anchorKey(anchor);
      const activeKey = branchAnchor ? anchorKey(branchAnchor) : null;
      const activeLine =
        activeKey === key && branchLineId === lineId && branchBaseFen
          ? { id: lineId, moves: branchMoves, baseFen: branchBaseFen }
          : null;
      const sourceGroup = savedVariations[key];
      const sourceLine = sourceOverride
        ? {
            id: lineId,
            moves: sourceOverride.moves,
            baseFen: sourceOverride.baseFen,
          }
        : activeLine ??
          (sourceGroup
            ? {
                id: lineId,
                moves: sourceGroup.lines.find((line) => line.id === lineId)?.moves ?? [],
                baseFen: sourceGroup.baseFen,
              }
            : null);
      if (!sourceLine || !sourceLine.moves.length) return;

      const cappedCursor = Math.min(Math.max(cursor, 0), sourceLine.moves.length);
      const chess = new Chess();
      chess.load(sourceLine.baseFen);
      for (let i = 0; i < cappedCursor; i += 1) {
        const move = sourceLine.moves[i];
        chess.move({ from: move.from, to: move.to, promotion: move.promotion ?? undefined });
      }

      const prev =
        cappedCursor > 0
          ? sourceLine.moves[cappedCursor - 1]
          : anchor.section === "fullgame" && anchor.ply > 0
            ? fullGameMoves[anchor.ply - 1]
            : undefined;
      branchCursorRef.current = cappedCursor;
      branchChessRef.current = chess;
      branchModeRef.current = true;
      branchAnchorRef.current = anchor;
      branchBaseFenRef.current = sourceLine.baseFen;
      branchMovesRef.current = sourceLine.moves;
      branchLineIdRef.current = sourceLine.id;
      syncRevealBoardImmediate(chess.fen(), prev);
      setBranchAnchor(anchor);
      setBranchBaseFen(sourceLine.baseFen);
      setBranchMoves(sourceLine.moves);
      setBranchLineId(sourceLine.id);
      setBranchCursor(cappedCursor);
      setBranchMode(true);
      recordVariationNotationCursor({
        anchor,
        lineId: sourceLine.id,
        cursor: cappedCursor,
        lineLength: sourceLine.moves.length,
      });
      setAutoReveal(false);
      setBoardFen(chess.fen());
      if (prev) {
        const isCapture = /x/.test(prev.san);
        const isCheck = /[+#]$/.test(prev.san);
        const soundType: MoveSoundType = isCheck
          ? "check"
          : isCapture
            ? "capture"
            : "move";
        playMoveSound(soundType);
      }
    },
    [
      branchAnchor,
      branchBaseFen,
      branchLineId,
      branchMoves,
      fullGameMoves,
      playMoveSound,
      recordVariationNotationCursor,
      savedVariations,
      syncRevealBoardImmediate,
    ],
  );

  const userTrialDivergencePreview = useMemo<UserTrialDivergencePreview | null>(() => {
    if (fullGameStartPly < 0) return null;
    const lineId = `user_trial:${position?.id ?? index}`;
    const trialVariation = buildNaturalUserTrialVariation({
      startPly: fullGameStartPly,
      fullGameMoves,
      fullGameFens,
      fallbackBaseFen: boardFen,
      userTrialMoves,
      lineId,
      moveQuality: userTrialQualityByLineId[lineId],
    });
    if (!trialVariation) return null;

    const anchorPly = trialVariation.anchor.ply;
    const originalMove = fullGameMoves[anchorPly];
    const userTrialMove = trialVariation.moves[0];
    if (!originalMove || !userTrialMove) {
      return null;
    }

    return {
      anchorPly,
      lineAnchorPly: trialVariation.anchor.ply,
      lineId: trialVariation.lineId,
      baseFen: trialVariation.baseFen,
      lineMoves: trialVariation.moves,
      branchCursor: 1,
      originalMove,
      userTrialMove,
    };
  }, [
    boardFen,
    fullGameFens,
    fullGameMoves,
    fullGameStartPly,
    index,
    position?.id,
    userTrialQualityByLineId,
    userTrialMoves,
  ]);

  const activeUserTrialDivergencePreview = useMemo(() => {
    if (phase !== "reveal" || branchMode) return null;
    if (fullGameCursor === null) return null;
    if (!userTrialDivergencePreview) return null;
    return fullGameCursor === userTrialDivergencePreview.anchorPly
      ? userTrialDivergencePreview
      : null;
  }, [branchMode, fullGameCursor, phase, userTrialDivergencePreview]);

  useEffect(() => {
    activeUserTrialDivergencePreviewRef.current = activeUserTrialDivergencePreview;
  }, [activeUserTrialDivergencePreview]);

  const getReviewLineScoringCacheKey = useCallback(
    (baseFen: string, moves: FullGameMove[], masterMovesUci: string[]) => {
      return buildQuickPlayReviewLineScoringCacheKey({
        playerColor,
        baseFen,
        moves,
        masterMovesUci,
        searchMode: "summary",
        depth: reviewDepth,
        movetimeMs: reviewMoveTimeMs,
      });
    },
    [playerColor, reviewDepth, reviewMoveTimeMs],
  );

  const getReviewAnalysis = useCallback(
    async (
      fen: string,
      multiPv = 1,
      signal?: AbortSignal,
    ): Promise<AnalysisResult> => {
      return runQuickPlayReviewAnalysis({
        analyze,
        fen,
        depth: reviewDepth,
        movetimeMs: reviewMoveTimeMs,
        fallbackDepth: Math.min(30, reviewDepth + 2),
        fallbackMoveTimeMs: Math.min(2400, Math.max(1000, reviewMoveTimeMs * 2)),
        multiPv,
        signal,
        searchMode: "summary",
        cache: reviewFenAnalysisCacheRef.current,
      });
    },
    [analyze, reviewDepth, reviewMoveTimeMs],
  );

  const evaluateUserLineScoring = useCallback(
    async (
      baseFen: string,
      moves: FullGameMove[],
      masterMovesUci: string[],
      options?: { signal?: AbortSignal },
    ): Promise<QuickPlayLineScoringResult> => {
      const signal = options?.signal;
      const assertNotAborted = () => {
        if (signal?.aborted) {
          throw new AnalysisCancelledError();
        }
      };

      assertNotAborted();
      const cacheKey = getReviewLineScoringCacheKey(baseFen, moves, masterMovesUci);
      const cached = reviewLineScoringCacheRef.current.get(cacheKey);
      if (cached) return cached;
      const inFlight = reviewLineScoringInFlightRef.current.get(cacheKey);
      if (inFlight) return inFlight;

      const expectedSession = reviewSessionRef.current;
      const run = async (): Promise<QuickPlayLineScoringResult> => {
        assertNotAborted();
        return evaluateQuickPlayLineScoring({
          baseFen,
          moves,
          masterMovesUci,
          playerColor,
          getReviewAnalysis,
          signal,
        });
      };

      const promise = run().then((result) => {
        if (!signal?.aborted && reviewSessionRef.current === expectedSession) {
          reviewLineScoringCacheRef.current.set(cacheKey, result);
        }
        return result;
      });
      reviewLineScoringInFlightRef.current.set(cacheKey, promise);
      try {
        return await promise;
      } finally {
        reviewLineScoringInFlightRef.current.delete(cacheKey);
      }
    },
    [getReviewAnalysis, getReviewLineScoringCacheKey, playerColor],
  );

  const computeCanonicalMasterReference = useCallback(
    async (signal?: AbortSignal): Promise<QuickPlayCanonicalMasterReferenceResult> => {
      return computeQuickPlayCanonicalMasterReference({
        position,
        playerColor,
        requiredUserMoves,
        evaluateUserLineScoring,
        signal,
      });
    },
    [evaluateUserLineScoring, playerColor, position, requiredUserMoves],
  );

  const logMasterAccuracyTrace = useCallback(
    (params: {
      traceKey: string;
      context: string;
      positionId: string | null | undefined;
      userAccuracyResult: PuzzleAccuracyResult | null;
      masterReferenceDiagnostics: MasterReferenceAccuracyDiagnostics | null;
      moveDetails: MoveAccuracyDetail[];
      comparisonMode?: "master_relative" | "engine_only";
      note?: string;
    }) => {
      if (!masterAccuracyTraceEnabledRef.current) return;
      if (masterAccuracyTraceDedupRef.current.has(params.traceKey)) return;
      masterAccuracyTraceDedupRef.current.add(params.traceKey);

      const userDiagnostics = params.userAccuracyResult
        ? buildPuzzleAccuracyDiagnostics(params.userAccuracyResult)
        : null;
      const masterDiagnostics = params.masterReferenceDiagnostics?.diagnostics ?? null;
      const comparableMoves = params.masterReferenceDiagnostics?.comparableMoveCount ?? 0;
      const traceLabel = `[quick-play][master-trace] ${params.context} ${params.positionId ?? "unknown-position"}`;

      console.groupCollapsed(traceLabel);
      if (params.note) {
        console.info(params.note);
      }
      if (params.comparisonMode) {
        console.info("comparison_mode", params.comparisonMode);
      }
      if (userDiagnostics) {
        console.info("user_accuracy", {
          final: userDiagnostics.finalPuzzleAccuracy,
          raw: userDiagnostics.rawPuzzleAccuracy,
          capLevel: userDiagnostics.capLevel,
          capCeiling: userDiagnostics.capCeiling,
          weightedLossCp: userDiagnostics.weightedLossCp,
          maxLossCp: userDiagnostics.maxLossCp,
          maxWinPercentLoss: userDiagnostics.maxWinPercentLoss,
        });
      } else {
        console.info("user_accuracy", "unavailable");
      }
      if (masterDiagnostics) {
        console.info("master_reference_accuracy", {
          final: masterDiagnostics.finalPuzzleAccuracy,
          raw: masterDiagnostics.rawPuzzleAccuracy,
          capLevel: masterDiagnostics.capLevel,
          capCeiling: masterDiagnostics.capCeiling,
          comparableMoves,
        });
      } else {
        console.info("master_reference_accuracy", "unavailable", { comparableMoves });
      }
      if (params.moveDetails.length) {
        console.table(
          params.moveDetails.map((detail) => ({
            ply: detail.ply,
            san: detail.san,
            moveAccuracy: detail.moveAccuracy,
            lossCp: detail.lossCp,
            winPercentLoss: detail.winPercentLoss,
            vsMasterWinDelta: detail.vsMasterWinDelta,
            exactGameMove: detail.isExactGameMove,
          })),
        );
      }
      console.groupEnd();
    },
    [],
  );

  const finalizeLineToSummary = useCallback(
    async (chess: Chess, reason: "normal" | "finish_now" = "normal") => {
      if (!position) return;
      if (reason === "finish_now" && userMoveCountRef.current <= 0) {
        reviewAbortControllerRef.current?.abort();
        reviewAbortControllerRef.current = new AbortController();
        reviewSessionRef.current += 1;
        summarySnapshotRef.current = null;
        setSummarySnapshot(null);
        setIsLoadingEval(false);
        setSummaryScoringPending(false);
        setSummaryCanonicalMasterPending(false);
        setCurrentPuzzleAccuracy(null);
        setSummaryMasterReferenceEstimate(null);
        setSummaryMasterReferenceStatus("unavailable");
        setSummaryMasterReferenceUnavailableReason(
          "Play at least one move to compare with the original game.",
        );
        setSummaryTierOverride(null);
        setSummaryComparisonMode("master_relative");
        setSummaryTerminalOutcome("none");
        setSummaryEndedEarly(true);
        setUserTrialMoves([]);
        setUserTrialInjected(false);
        setEnginePendingMove(false);
        userThinkStartedAtRef.current = null;
        setPhase("summary");
        isBusyRef.current = false;
        return;
      }
      let provisionalSummaryOpened = false;
      let reviewController = reviewAbortControllerRef.current;
      if (!reviewController || reviewController.signal.aborted) {
        reviewController = new AbortController();
        reviewAbortControllerRef.current = reviewController;
      }
      const reviewSignal = reviewController.signal;
      const reviewSessionAtStart = reviewSessionRef.current;
      const assertNotAborted = () => {
        if (
          reviewSignal.aborted ||
          reviewSessionRef.current !== reviewSessionAtStart
        ) {
          throw new AnalysisCancelledError();
        }
      };
      setIsLoadingEval(true);
      setScoringFailed(false);
      setSummaryScoringPending(true);
      summarySnapshotRef.current = null;
      setSummarySnapshot(null);
      setSummaryCanonicalMasterPending(false);
      setCurrentPuzzleAccuracy(null);
      setSummaryMasterReferenceEstimate(null);
      setSummaryMasterReferenceStatus("unavailable");
      setSummaryMasterReferenceUnavailableReason(null);
      setSummaryTierOverride(null);
      try {
        assertNotAborted();
        const result = await analyze(chess.fen(), {
          depth: reviewDepth,
          movetimeMs: reviewMoveTimeMs,
          searchMode: "summary",
          signal: reviewSignal,
        });
        assertNotAborted();
        const userLineHistory = chess.history({ verbose: true }) as Move[];
        const trialMoves: FullGameMove[] = userLineHistory.map((move) => ({
          san: move.san,
          from: move.from,
          to: move.to,
          promotion: move.promotion ?? null,
        }));
        const fallbackStart =
          position.starting_eval !== null && position.starting_eval !== undefined
            ? normalizeEvalCp(position.starting_eval * 100) ?? 0
            : 0;
        let normalizedStartCp = startEvalCpRef.current;
        if (normalizedStartCp === null) {
          const startResult = await analyze(position.fen, {
            depth: reviewDepth,
            movetimeMs: reviewMoveTimeMs,
            searchMode: "summary",
            signal: reviewSignal,
          });
          assertNotAborted();
          normalizedStartCp = normalizeEvalCp(startResult.scoreCp) ?? fallbackStart;
          startEvalCpRef.current = normalizedStartCp;
          setStartEval(normalizedStartCp);
        }
        const terminalEndCp = resolveTerminalWhiteEvalCp(chess);
        const normalizedEndCp = normalizeEvalCp(terminalEndCp ?? result.scoreCp) ?? normalizedStartCp;
        const normalizedDeltaCp = computeQuickPlayEvalDeltaCp(
          normalizedStartCp,
          normalizedEndCp,
          playerColor,
        );
        assertNotAborted();
        const normalizedMasterDeltaCp = await computeMasterDeltaFromStart(
          normalizedStartCp,
          reviewSignal,
        );
        assertNotAborted();
        const gapVsMasterCp = computeGapVsMaster(normalizedDeltaCp, normalizedMasterDeltaCp);
        const lineScoring = await evaluateUserLineScoring(position.fen, trialMoves, masterLineUci, {
          signal: reviewSignal,
        });
        assertNotAborted();
        const puzzleAccuracy = lineScoring.accuracy;
        const expectedMoves = userLineHistory.filter((move) =>
          move.color === (playerColor === "white" ? "w" : "b"),
        ).length;
        if (!puzzleAccuracy || !expectedMoves || lineScoring.moveDetails.length !== expectedMoves ||
            !Number.isFinite(puzzleAccuracy.puzzleAccuracy)) {
          throw new Error("Incomplete move analysis");
        }
        const decision = compareSharedDecision(lineScoring.moveDetails, expectedMoves);
        const directMasterReferenceDiagnostics = computeMasterReferenceAccuracyDiagnostics(
          lineScoring.moveDetails,
        );
        const trialMovesUci = trialMoves.map((move) => toUci(move));
        const masterCoverageReady = masterLineUci.length >= trialMoves.length;
        const comparableMoveDetails = lineScoring.moveDetails.filter(
          (detail) => detail.vsMasterWinDelta !== null || detail.isExactGameMove,
        );
        const comparisonMode: "master_relative" | "engine_only" =
          normalizedMasterDeltaCp !== null &&
          masterCoverageReady &&
          lineScoring.moveDetails.length > 0 &&
          comparableMoveDetails.length === lineScoring.moveDetails.length
            ? "master_relative"
            : "engine_only";

        const rawBaseFeedback = buildSummaryFeedback({
          masterName: trainingSideName,
          userDeltaCp: normalizedDeltaCp,
          masterDeltaCp: normalizedMasterDeltaCp,
          userMovesUci: trialMoves.map((move) => toUci(move)),
          masterMovesUci: masterLineUci,
          requiredPlies: trialMoves.length,
          locale,
        });
        const comparableBaseTier = enforceMasterComparableTier(rawBaseFeedback.tier, comparisonMode);
        const baseFeedback =
          comparableBaseTier === rawBaseFeedback.tier
            ? rawBaseFeedback
            : buildSummaryFeedbackFromTier(comparableBaseTier, trainingSideName, locale);
        const adjustedTier = applySecondaryAccuracyAdjustment(
          baseFeedback.tier,
          gapVsMasterCp,
          puzzleAccuracy?.puzzleAccuracy ?? null,
        );
        const consistencyTier = enforceMasterComparableTier(
          resolveCoreSummaryTier({
            candidateTier: adjustedTier,
            moveDetails: lineScoring.moveDetails,
            gapVsMasterCp,
          }),
          comparisonMode,
        );
        const userTurn = playerColor === "white" ? "w" : "b";
        const terminalOutcome: "none" | "user_checkmated" | "opponent_checkmated" =
          chess.isCheckmate()
            ? chess.turn() === userTurn
              ? "user_checkmated"
              : "opponent_checkmated"
            : "none";
        const guardedConsistencyTier = applyCriticalOutcomeGuards({
          candidateTier: consistencyTier,
          moveDetails: lineScoring.moveDetails,
          userCheckmated: terminalOutcome === "user_checkmated",
          opponentCheckmated: terminalOutcome === "opponent_checkmated",
        });
        assertNotAborted();

        logMasterAccuracyTrace({
          traceKey: `finalize:${position.id}:${index}:${reason}:${trialMoves.length}`,
          context: reason === "finish_now" ? "finish-now-summary" : "summary",
          positionId: position.id,
          userAccuracyResult: puzzleAccuracy,
          masterReferenceDiagnostics: directMasterReferenceDiagnostics,
          moveDetails: lineScoring.moveDetails,
          comparisonMode,
          note:
            comparisonMode === "engine_only"
              ? "Master-relative comparison was reduced to engine-only mode."
              : undefined,
        });

        summarySnapshotRef.current = null;
        setSummarySnapshot(null);
        masterDeltaEvalRef.current = normalizedMasterDeltaCp;
        setMasterDeltaEval(normalizedMasterDeltaCp);
        setSummaryMasterReferenceEstimate(null);
        setSummaryMasterReferenceStatus("calculating");
        setSummaryMasterReferenceUnavailableReason(null);
        setUserTrialMoves(trialMoves);
        setUserTrialInjected(false);
        setCurrentPuzzleAccuracy(puzzleAccuracy);
        setSummaryEndedEarly(reason === "finish_now");
        setSummaryTierOverride(guardedConsistencyTier);
        setSummaryComparisonMode(comparisonMode);
        setSummaryTerminalOutcome(terminalOutcome);
        puzzleTimingByIndexRef.current.set(index + 1, {
          positionId: position.id,
          puzzleIndex: index + 1,
          thinkTimesMs: [...currentPuzzleThinkTimesRef.current],
          moveDetails: lineScoring.moveDetails,
        });
        userThinkStartedAtRef.current = null;
        {
          const trialLineId = `user_trial:${position.id ?? index}`;
          setUserTrialMoveDetailsByLineId((prev) => ({
            ...prev,
            [trialLineId]: lineScoring.moveDetails,
          }));
          const phaseTwoQuality = buildPhaseTwoQualityFromMoveDetails({
            baseFen: position.fen,
            moves: trialMoves,
            moveDetails: lineScoring.moveDetails,
            playerColor,
          });
          setUserTrialQualityByLineId((prev) => ({ ...prev, [trialLineId]: phaseTwoQuality }));
          setUserTrialQualityKeyByLineId((prev) => ({
            ...prev,
            [trialLineId]: userTrialQualityConfigKey,
          }));
        }
        setEndEval(normalizedEndCp);
        setDeltaEval(normalizedDeltaCp);
        setSummaryCanonicalMasterPending(true);
        setEnginePendingMove(false);
        setIsLoadingEval(false);
        setPhase("summary");
        isBusyRef.current = false;
        provisionalSummaryOpened = true;

        let canonicalMasterReference: QuickPlayCanonicalMasterReferenceResult;
        try {
          canonicalMasterReference = await computeCanonicalMasterReference(reviewSignal);
          assertNotAborted();
        } catch (error) {
          if (isAnalysisCancelledError(error)) {
            throw error;
          }
          canonicalMasterReference = {
            accuracy: null,
            comparableMoveCount: 0,
            diagnostics: null,
            moveDetails: [],
            status: "unavailable",
            unavailableReason: "Reference evaluation could not be completed for this line.",
          };
        }

        logMasterAccuracyTrace({
          traceKey: `canonical-fixed:${position.id}:${index}:${requiredUserMoves}`,
          context: "canonical-master-fixed-summary",
          positionId: position.id,
          userAccuracyResult:
            canonicalMasterReference.status === "ready"
              ? {
                  puzzleAccuracy: canonicalMasterReference.accuracy ?? 0,
                  rawPuzzleAccuracy: canonicalMasterReference.accuracy ?? 0,
                  capLevel: "none",
                  capCeiling: null,
                  weightedLossCp: 0,
                  moveDetails: canonicalMasterReference.moveDetails,
                }
              : null,
          masterReferenceDiagnostics: canonicalMasterReference.diagnostics,
          moveDetails: canonicalMasterReference.moveDetails,
          note: "Frozen canonical master reference for phase-1 summary display.",
        });

        const summarySnapshotValue = createQuickPlaySummarySnapshot({
          positionId: position.id,
          puzzleIndex: index + 1,
          endedEarly: reason === "finish_now",
          userMovesUci: trialMovesUci,
          moveDetails: lineScoring.moveDetails,
          puzzleAccuracy,
          startCp: normalizedStartCp,
          endCp: normalizedEndCp,
          deltaCp: normalizedDeltaCp,
          masterDeltaCp: normalizedMasterDeltaCp,
          gapVsMasterCp,
          tier: guardedConsistencyTier,
          comparisonMode,
          terminalOutcome,
          masterReferenceAccuracy: canonicalMasterReference.accuracy,
          masterReferenceComparableMoveCount: canonicalMasterReference.comparableMoveCount,
          masterReferenceStatus: canonicalMasterReference.status,
          masterReferenceUnavailableReason: canonicalMasterReference.unavailableReason,
        });

        summarySnapshotRef.current = summarySnapshotValue;
        setSummarySnapshot(summarySnapshotValue);
        masterDeltaEvalRef.current = normalizedMasterDeltaCp;
        setMasterDeltaEval(normalizedMasterDeltaCp);
        setSummaryMasterReferenceEstimate(summarySnapshotValue.masterReferenceAccuracy);
        setSummaryMasterReferenceStatus(summarySnapshotValue.masterReferenceStatus);
        setSummaryMasterReferenceUnavailableReason(
          summarySnapshotValue.masterReferenceUnavailableReason,
        );
        setUserTrialMoves(trialMoves);
        setUserTrialInjected(false);
        setCurrentPuzzleAccuracy(summarySnapshotValue.puzzleAccuracy);
        setSummaryEndedEarly(summarySnapshotValue.endedEarly);
        setSummaryTierOverride(summarySnapshotValue.tier);
        setSummaryComparisonMode(summarySnapshotValue.comparisonMode);
        setSummaryTerminalOutcome(summarySnapshotValue.terminalOutcome);
        setEndEval(summarySnapshotValue.endCp);
        setDeltaEval(summarySnapshotValue.deltaCp);
        if (reason === "finish_now") {
          // The player requested a preview before the scheduled replies finished.
          // Keep the analysis available without crediting a full attempt.
          setPuzzleRecords((prev) => prev.filter((record) => record.puzzleIndex !== index + 1));
          return;
        }
        setPuzzleRecords((prev) => {
          const worstMove = summarySnapshotValue.puzzleAccuracy?.moveDetails
            ? [...summarySnapshotValue.puzzleAccuracy.moveDetails].sort(
                (a, b) => b.winPercentLoss - a.winPercentLoss || b.lossCp - a.lossCp,
              )[0]
            : undefined;
          const nextRecord: QuickPlayPuzzleRecord = {
            positionId: position.id,
            puzzleIndex: index + 1,
            tier: summarySnapshotValue.tier,
            startCp: summarySnapshotValue.startCp,
            endCp: summarySnapshotValue.endCp,
            gapVsMasterCp: summarySnapshotValue.gapVsMasterCp,
            puzzleAccuracy: puzzleAccuracy.puzzleAccuracy,
            decision,
            scoreVersion: 2,
            masterReferenceAccuracy: summarySnapshotValue.masterReferenceAccuracy,
            worstMove,
            comparisonMode: summarySnapshotValue.comparisonMode,
          };
          const filtered = prev.filter((record) => record.puzzleIndex !== nextRecord.puzzleIndex);
          const next = [...filtered, nextRecord].sort((a, b) => a.puzzleIndex - b.puzzleIndex);
          return next;
        });
      } catch (error) {
        if (isAnalysisCancelledError(error)) {
          return;
        }
        if (!provisionalSummaryOpened) {
          setScoringFailed(true);
          setEnginePendingMove(false);
          isBusyRef.current = false;
        }
        if (provisionalSummaryOpened) {
          setSummaryMasterReferenceEstimate(null);
          setSummaryMasterReferenceStatus("unavailable");
          setSummaryMasterReferenceUnavailableReason(
            "Reference evaluation could not be completed for this line.",
          );
          setEnginePendingMove(false);
          isBusyRef.current = false;
        }
        if (process.env.NODE_ENV !== "production") {
          console.debug("[quick-play] finalizeLineToSummary failed", error);
        }
      } finally {
        setSummaryCanonicalMasterPending(false);
        setSummaryScoringPending(false);
        setIsLoadingEval(false);
      }
    },
    [
      analyze,
      computeMasterDeltaFromStart,
      playerColor,
      position,
      evaluateUserLineScoring,
      trainingSideName,
      masterLineUci,
      index,
      locale,
      userTrialQualityConfigKey,
      logMasterAccuracyTrace,
      computeCanonicalMasterReference,
      requiredUserMoves,
      reviewDepth,
      reviewMoveTimeMs,
    ],
  );

  const handleAfterMove = useCallback(async () => {
    if (phaseRef.current !== "play") return;
    if (!position) return;
    const chess = chessRef.current;

    const applyUciMove = (uci: string): Move | null => {
      const parsed = uciToMove(uci);
      if (!parsed) return null;
      const move = chess.move(parsed);
      if (!move) return null;
      lastMoveRef.current = [move.from as Key, move.to as Key];
      return move as Move;
    };

    const playOpponentMove = async (forcedReplyUci: string | null) => {
      setEnginePendingMove(true);
      const replyFen = chess.fen();
      try {
        const thinkStartedAt = Date.now();
        const reply = await requestReply({
          position: { fen: replyFen, ...resolveMaia2ReplyRatings({ sessionSource, opponentColor, playerColor }) },
          seed: [position.id, chess.history().length, replyFen].join(":"),
          historical: forcedReplyUci,
          canReview: true,
          playStockfish: async () => (await analyze(replyFen, {
            depth: moveDepth, movetimeMs: moveMoveTimeMs,
          })).bestMoveUci ?? null,
        });
        if (chessRef.current !== chess || phaseRef.current !== "play") return false;
        if (reply.source === "review") {
          await finalizeLineToSummary(chess, "finish_now");
          return false;
        }
        if (!reply.uci) return false;
        await waitRemainingMs(thinkStartedAt, quickPlaySettingsRef.current.analysisMoveTimeMs);
        if (chessRef.current !== chess || chess.fen() !== replyFen || phaseRef.current !== "play") return false;
        const move = applyUciMove(reply.uci);
        if (!move) return false;
        setOpponentReplySource(reply.source);
        setBoardFromChess({ deferUi: true, lockInteraction: true });
        playMoveSound(move.san.includes("+") ? "check" : move.captured ? "capture" : "move");
        noticeSeqRef.current += 1;
        setEphemeralNotice({
          id: noticeSeqRef.current,
          text: reply.source === "historical"
            ? `Matched ${trainingSideName}'s move. Game reply: ${move.san}`
            : `${reply.source === "maia2" ? "Maia" : "Stockfish"} replied ${move.san}`,
          tone: reply.source === "historical" ? "success" : "info",
          expiresAt: Date.now() + 2400,
        });
        return true;
      } finally {
        if (chessRef.current === chess) setEnginePendingMove(false);
      }
    };

    const isPlayerToMove =
      (chess.turn() === "w" && playerColor === "white") ||
      (chess.turn() === "b" && playerColor === "black");

    if (
      shouldFinalizeWithoutOpponentReply({
        isPlayerToMove,
        userMoveCount: userMoveCountRef.current,
        requiredUserMoves,
        isGameOver: chess.isGameOver(),
      })
    ) {
      await finalizeLineToSummary(chess);
      userThinkStartedAtRef.current = null;
      return;
    }

    if (chess.isGameOver()) {
      await finalizeLineToSummary(chess);
      userThinkStartedAtRef.current = null;
      return;
    }

    if (!isPlayerToMove) {
      if (!await playOpponentMove(getForcedMasterReplyUci(chess))) return;
      if (chess.isGameOver()) {
        await finalizeLineToSummary(chess);
        userThinkStartedAtRef.current = null;
        return;
      }
      if (userMoveCountRef.current >= requiredUserMoves) {
        await finalizeLineToSummary(chess);
        userThinkStartedAtRef.current = null;
        return;
      }
      isBusyRef.current = false;
      setBoardFromChess({ deferUi: true });
      const playerTurnAfterOpponentMove =
        (chess.turn() === "w" && playerColor === "white") ||
        (chess.turn() === "b" && playerColor === "black");
      userThinkStartedAtRef.current = playerTurnAfterOpponentMove ? Date.now() : null;
      return;
    }
    isBusyRef.current = false;
    setBoardFromChess({ deferUi: true });
    const playerTurnNow =
      (chess.turn() === "w" && playerColor === "white") ||
      (chess.turn() === "b" && playerColor === "black");
    userThinkStartedAtRef.current = playerTurnNow ? Date.now() : null;
  }, [
    analyze,
    finalizeLineToSummary,
    getForcedMasterReplyUci,
    requestReply,
    position,
    playerColor,
    setBoardFromChess,
    playMoveSound,
    requiredUserMoves,
    moveDepth,
    moveMoveTimeMs,
    trainingSideName,
    sessionSource,
    opponentColor,
  ]);

  useEffect(() => {
    setBoardFromChessRef.current = setBoardFromChess;
  }, [setBoardFromChess]);

  useEffect(() => {
    handleAfterMoveRef.current = handleAfterMove;
  }, [handleAfterMove]);

  const initializePosition = useCallback(async (options?: { preserveResetCounter?: boolean }) => {
    if (!position) return;
    revealLoadTokenRef.current += 1;
    setRevealContextLoading(false);
    setAutoReveal(false);
    cancelRevealAnalysisWork();
    reviewAbortControllerRef.current?.abort();
    reviewAbortControllerRef.current = new AbortController();
    reviewSessionRef.current += 1;
    reviewLineScoringCacheRef.current.clear();
    reviewLineScoringInFlightRef.current.clear();
    setScoringFailed(false);
    if (index === 0) {
      if (!sessionSource?.lessonId || !readLessonResumeSnapshot(sessionSource.lessonId)) setPuzzleRecords([]);
      setSetSummary(null);
      reviewFenAnalysisCacheRef.current.clear();
    }
    const chess = new Chess();
    if (!safeLoadFen(chess, position.fen)) {
      noticeSeqRef.current += 1;
      setEphemeralNotice({
        id: noticeSeqRef.current,
        text: "Skipped one position because its FEN was invalid.",
        tone: "info",
        expiresAt: Date.now() + 2800,
      });
      setIsLoadingEval(false);
      setSummaryScoringPending(false);
      setSummaryCanonicalMasterPending(false);
      if (index < positions.length - 1) {
        setIndex((prev) => prev + 1);
      } else {
        setPhase("done");
      }
      return;
    }
    chessRef.current = chess;
    branchChessRef.current = null;
    isBusyRef.current = false;
    phaseRef.current = "play";
    setPhase("play");
    setAutoReveal(quickPlaySettingsRef.current.autoPlayMasterLine);
    setStartEval(null);
    setEndEval(null);
    setDeltaEval(null);
    setMasterDeltaEval(null);
    startEvalCpRef.current = null;
    masterDeltaEvalRef.current = null;
    setUserMoveCount(0);
    setTargetLineShineActive(false);
    setEnginePendingMove(false);
    cancelReply();
    setOpponentReplySource(null);
    userMoveCountRef.current = 0;
    targetLineShineFiredRef.current = false;
    transitionNotationToMainline("mainline");
    setSavedVariations({});
    setUserTrialMoves([]);
    setUserTrialInjected(false);
    setUserTrialQualityByLineId({});
    setUserTrialQualityKeyByLineId({});
    setUserTrialMoveDetailsByLineId({});
    userTrialQualityInFlightRef.current.clear();
    currentPuzzleThinkTimesRef.current = [];
    puzzleTimingByIndexRef.current.delete(index + 1);
    setEphemeralNotice(null);
    setSummaryScoringPending(false);
    setSummaryEndedEarly(false);
    summarySnapshotRef.current = null;
    setSummarySnapshot(null);
    setSummaryCanonicalMasterPending(false);
    setCurrentPuzzleAccuracy(null);
    setSummaryMasterReferenceEstimate(null);
    setSummaryMasterReferenceStatus("unavailable");
    setSummaryMasterReferenceUnavailableReason(null);
    setSummaryTierOverride(null);
    setSummaryComparisonMode("master_relative");
    setSummaryTerminalOutcome("none");
    if (options?.preserveResetCounter) {
      // Keep current counter when resetting the same puzzle.
    } else if (pendingHydratedResetsRemainingRef.current !== null) {
      setResetsRemaining(pendingHydratedResetsRemainingRef.current);
      pendingHydratedResetsRemainingRef.current = null;
    } else {
      const lessonId = sessionSource?.lessonId ?? null;
      const resetCounterSnapshot = lessonId
        ? readLessonResetCounterSnapshot(lessonId)
        : null;
      if (resetCounterSnapshot && resetCounterSnapshot.positionId === position.id) {
        setResetsRemaining(resetCounterSnapshot.resetsRemaining);
      } else {
        setResetsRemaining(getInitialResetsRemaining());
      }
    }
    didAutoScrollRevealRef.current = false;
    lastMoveRef.current = undefined;
    setBoardFen(chess.fen());
    setMoveRows([]);
    setBoardFromChessRef.current?.({ skipConfigSync: false });

    const isPlayerToMove = chess.turn() === (playerColor === "white" ? "w" : "b");
    if (!isPlayerToMove) {
      setEnginePendingMove(true);
      const fen = chess.fen();
      try {
        const reply = await requestReply({
          position: { fen, eloSelf: maiaWarmupRatings.eloSelf, eloOppo: maiaWarmupRatings.eloOppo },
          seed: [position.id, 0, fen].join(":"),
          historical: masterLineUci[0] ?? null,
          canReview: false,
          playStockfish: async () => (await analyze(fen, {
            depth: moveDepth, movetimeMs: moveMoveTimeMs,
          })).bestMoveUci ?? null,
        });
        if (!reply.uci || chessRef.current !== chess || chess.fen() !== fen) return;
        const move = chess.move(reply.uci);
        lastMoveRef.current = [move.from as Key, move.to as Key];
        setOpponentReplySource(reply.source);
        setBoardFromChessRef.current?.();
      } finally {
        if (chessRef.current === chess) setEnginePendingMove(false);
      }
    }

    const playerTurnAfterPrep =
      (chess.turn() === "w" && playerColor === "white") ||
      (chess.turn() === "b" && playerColor === "black");
    userThinkStartedAtRef.current = playerTurnAfterPrep ? Date.now() : null;

    setIsLoadingEval(true);
    try {
      const fallbackStart =
        position.starting_eval !== null && position.starting_eval !== undefined
          ? Math.round(position.starting_eval * 100)
          : 0;
      const persistedStart = readPersistedAnalysis(chess.fen(), evalMoveTimeMs);
      const seededStartCp = persistedStart?.scoreCp ?? fallbackStart;
      startEvalCpRef.current = seededStartCp;
      setStartEval(seededStartCp);
      const startResult = await analyze(chess.fen(), {
        depth: evalDepth,
        movetimeMs: evalMoveTimeMs,
      });
      if (chessRef.current !== chess) return;
      const normalizedStartCp = startResult.scoreCp ?? seededStartCp;
      startEvalCpRef.current = normalizedStartCp;
      setStartEval(normalizedStartCp);
    } finally {
      if (chessRef.current === chess) setIsLoadingEval(false);
    }
  }, [
    analyze,
    playerColor,
    position,
    index,
    moveDepth,
    moveMoveTimeMs,
    evalDepth,
    evalMoveTimeMs,
    positions.length,
    sessionSource?.lessonId,
    maiaWarmupRatings.eloSelf,
    maiaWarmupRatings.eloOppo,
    masterLineUci,
    cancelReply,
    requestReply,
    cancelRevealAnalysisWork,
    transitionNotationToMainline,
  ]);

  useEffect(() => {
    initializePosition();
  }, [initializePosition]);

  useEffect(() => {
    if (phase === "play" || phase === "reveal") return;
    setPromotionRequest(null);
  }, [phase]);

  useEffect(() => {
    if (phase !== "play") return;
    if (!position) return;
    if (enginePendingMove) return;
    if (userMoveCountRef.current <= 0) return;
    const sessionAtStart = reviewSessionRef.current;
    const signal = reviewAbortControllerRef.current?.signal;
    const history = chessRef.current.history({ verbose: true }) as Move[];
    const trialMoves: FullGameMove[] = history.map((move) => ({
      san: move.san,
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? null,
    }));
    void evaluateUserLineScoring(position.fen, trialMoves, masterLineUci, { signal })
      .then(() => {
        if (reviewSessionRef.current !== sessionAtStart) return;
      })
      .catch((error) => {
        if (isAnalysisCancelledError(error)) return;
      });
  }, [enginePendingMove, evaluateUserLineScoring, masterLineUci, phase, position, userMoveCount]);

  const handleBoardAfter = useCallback(
    (
      orig: Key,
      dest: Key,
      forcedPromotion?: PromotionPiece | null,
      moveOptions?: { ctrlKey?: boolean },
    ) => {
      const normalizedPromotion = normalizePromotionPiece(forcedPromotion ?? null);
      const ctrlKeyPressed = Boolean(moveOptions?.ctrlKey);
      if (phaseRef.current === "play") {
        if (isBusyRef.current) return;
        const chess = chessRef.current;
        const promotionDecision = resolvePromotionDecision({
          explicitPromotion: normalizedPromotion,
          requiresPromotion: requiresPromotion(chess, orig, dest),
          autoQueenEnabled: quickPlaySettingsRef.current.autoQueenPromotion,
          ctrlKey: ctrlKeyPressed,
        });
        if (promotionDecision.shouldPrompt) {
          setPromotionRequest({ from: orig, to: dest, phase: "play" });
          return;
        }
        const move = chess.move({
          from: orig,
          to: dest,
          promotion: promotionDecision.promotion ?? "q",
        });
        if (!move) return;
        const now = Date.now();
        const startedAt = userThinkStartedAtRef.current;
        if (startedAt !== null && now >= startedAt) {
          currentPuzzleThinkTimesRef.current.push(now - startedAt);
        }
        userThinkStartedAtRef.current = null;
        setPromotionRequest(null);
        lastMoveRef.current = [move.from as Key, move.to as Key];
        const soundType: MoveSoundType = move.san.includes("+")
          ? "check"
          : move.captured
            ? "capture"
            : "move";
        playMoveSound(soundType);
        const nextUserMoveCount = userMoveCountRef.current + 1;
        userMoveCountRef.current = nextUserMoveCount;
        isBusyRef.current = true;
        startTransition(() => {
          setUserMoveCount(nextUserMoveCount);
        });
        setBoardFromChessRef.current?.({ deferUi: true, lockInteraction: true });
        handleAfterMoveRef.current?.();
        return;
      }

      if (phaseRef.current === "reveal") {
        let activeAnchor = branchAnchorRef.current ?? branchAnchor;
        let activeBaseFen = branchBaseFenRef.current ?? branchBaseFen;
        const expected = getExpectedMainlineMove();
        const promotionProbe = branchModeRef.current && branchChessRef.current
          ? branchChessRef.current
          : (() => {
              const probe = new Chess();
              try {
                probe.load(boardFenRef.current);
                return probe;
              } catch {
                return null;
              }
            })();
        const revealPromotionDecision = resolvePromotionDecision({
          explicitPromotion: normalizedPromotion,
          requiresPromotion: Boolean(
            promotionProbe && requiresPromotion(promotionProbe, orig, dest),
          ),
          autoQueenEnabled: quickPlaySettingsRef.current.autoQueenPromotion,
          ctrlKey: ctrlKeyPressed,
        });
        if (revealPromotionDecision.shouldPrompt) {
          setPromotionRequest({ from: orig, to: dest, phase: "reveal" });
          return;
        }
        const inputPromotion = revealPromotionDecision.promotion ?? "q";
        const activeUserTrialPreview = activeUserTrialDivergencePreviewRef.current;
        if (
          activeUserTrialPreview &&
          moveMatchesInput(
            activeUserTrialPreview.userTrialMove,
            orig,
            dest,
            inputPromotion,
          )
        ) {
          setPromotionRequest(null);
          openVariationLine(
            { section: "fullgame", ply: activeUserTrialPreview.lineAnchorPly },
            activeUserTrialPreview.lineId,
            activeUserTrialPreview.branchCursor,
            {
              moves: activeUserTrialPreview.lineMoves,
              baseFen: activeUserTrialPreview.baseFen,
            },
          );
          return;
        }
        const matchesMainline =
          !branchModeRef.current &&
          moveMatchesInput(expected ?? undefined, orig, dest, inputPromotion);

        if (matchesMainline) {
          if (fullGameCursor !== null && fullGameFens.length) {
            const nextPly = Math.min(fullGameCursor + 1, fullGameFens.length - 1);
            const nextFen = fullGameFens[nextPly];
            const nextMove = nextPly > 0 ? fullGameMoves[nextPly - 1] : undefined;
            syncRevealBoardImmediate(nextFen, nextMove);
            startTransition(() => {
              setAutoReveal(false);
              setFullGameCursor(nextPly);
              setBoardFen(nextFen);
            });
            if (nextMove) {
              const isCapture = /x/.test(nextMove.san);
              const isCheck = /[+#]$/.test(nextMove.san);
              const soundType: MoveSoundType = isCheck
                ? "check"
                : isCapture
                  ? "capture"
                  : "move";
              playMoveSound(soundType);
            }
            lastMoveRef.current = nextMove ? [nextMove.from as Key, nextMove.to as Key] : undefined;
            return;
          }
        }

        if (!branchModeRef.current || !branchChessRef.current) {
          const nextAnchor: BranchAnchor = { section: "fullgame", ply: fullGameCursor ?? fullGameStartPly };
          const nextKey = anchorKey(nextAnchor);
          const group = savedVariations[nextKey];
          activeAnchor = nextAnchor;

          const chess = new Chess();
          let selectedLine: VariationLine | null = null;
          if (group?.lines?.length) {
            selectedLine =
              group.lines.find((line) => {
                const first = line.moves[0];
                return first && moveMatchesInput(first, orig, dest, inputPromotion);
              }) ?? null;
          }
          if (group) {
            if (selectedLine) {
              openVariationLine(nextAnchor, selectedLine.id, 1, {
                moves: selectedLine.moves,
                baseFen: group.baseFen,
              });
              return;
            }
            chess.load(group.baseFen);
            branchBaseFenRef.current = group.baseFen;
            branchMovesRef.current = [];
            branchLineIdRef.current = null;
            setBranchBaseFen(group.baseFen);
            activeBaseFen = group.baseFen;
            setBranchMoves([]);
            setBranchLineId(null);
            setBranchCursor(0);
            branchCursorRef.current = 0;
          } else {
            chess.load(boardFenRef.current);
            branchBaseFenRef.current = boardFenRef.current;
            branchMovesRef.current = [];
            branchLineIdRef.current = null;
            setBranchBaseFen(boardFenRef.current);
            activeBaseFen = boardFenRef.current;
            setBranchMoves([]);
            setBranchLineId(null);
            setBranchCursor(0);
            branchCursorRef.current = 0;
          }
          branchChessRef.current = chess;
          branchAnchorRef.current = nextAnchor;
          setBranchAnchor(nextAnchor);
          branchModeRef.current = true;
          setBranchMode(true);
          recordVariationNotationCursor({
            anchor: nextAnchor,
            lineId: selectedLine?.id ?? null,
            cursor: 0,
            lineLength: selectedLine?.moves.length ?? 0,
          });
          setAutoReveal(false);
        }
        const chess = branchChessRef.current;
        if (!chess) return;
        if (!activeAnchor) return;
        if (!activeBaseFen) return;
        let move: Move | null = null;
        try {
          move = chess.move({
            from: orig,
            to: dest,
            promotion: inputPromotion,
          });
        } catch {
          return;
        }
        if (!move) return;
        setPromotionRequest(null);
        lastMoveRef.current = [move.from as Key, move.to as Key];
        const soundType: MoveSoundType = move.san.includes("+")
          ? "check"
          : move.captured
            ? "capture"
            : "move";
        playMoveSound(soundType);
        const newMove: FullGameMove = {
          san: move.san,
          from: move.from,
          to: move.to,
          promotion: move.promotion ?? null,
        };
        const sourceMoves = branchMovesRef.current.length > 0 ? branchMovesRef.current : branchMoves;
        const idx = branchCursorRef.current;
        const currentAtIdx = sourceMoves[idx];
        if (moveEquals(currentAtIdx, newMove)) {
          branchMovesRef.current = sourceMoves;
        } else {
          const candidateMoves =
            idx < sourceMoves.length
              ? [...sourceMoves.slice(0, idx), newMove]
              : [...sourceMoves, newMove];
          if (!validateVariation(activeBaseFen, toVariationMoves(candidateMoves))) {
            setEphemeralNotice({
              id: ++noticeSeqRef.current,
              text: "Variation move sequence is invalid from this anchor.",
              tone: "info",
              expiresAt: Date.now() + 2500,
            });
            const restored = new Chess();
            try {
              restored.load(activeBaseFen);
              for (let i = 0; i < idx; i += 1) {
                const restoreMove = sourceMoves[i];
                if (!restoreMove) break;
                restored.move({
                  from: restoreMove.from,
                  to: restoreMove.to,
                  promotion: restoreMove.promotion ?? undefined,
                });
              }
              branchChessRef.current = restored;
              syncRevealBoardImmediate(restored.fen(), sourceMoves[idx - 1]);
              setBoardFen(restored.fen());
            } catch {
              branchChessRef.current = chess;
            }
            branchMovesRef.current = sourceMoves;
            return;
          }

          const anchorKeyValue = anchorKey(activeAnchor);
          const anchorLines = savedVariations[anchorKeyValue]?.lines ?? [];
          const currentLineId = branchLineIdRef.current ?? branchLineId;
          const duplicate = anchorLines.find((line) =>
            line.id !== currentLineId &&
            areVariationSequencesEqual(toVariationMoves(line.moves), toVariationMoves(candidateMoves)),
          );

          let nextLineId = currentLineId;
          if (duplicate) {
            nextLineId = duplicate.id;
          } else if (!nextLineId || idx < sourceMoves.length) {
            nextLineId = buildVariationId(activeAnchor, candidateMoves);
          }
          branchLineIdRef.current = nextLineId;
          if (nextLineId !== branchLineId) {
            setBranchLineId(nextLineId);
          }
          branchMovesRef.current = candidateMoves;
          setBranchMoves(candidateMoves);

          if (nextLineId) {
            setSavedVariations((prev) => {
              const existingGroup = prev[anchorKeyValue];
              const existingLines = existingGroup?.lines ?? [];
              const existingIdx = existingLines.findIndex((line) => line.id === nextLineId);
              const nextLine: VariationLine = {
                id: nextLineId,
                moves: candidateMoves,
                kind: existingLines[existingIdx]?.kind ?? "analysis",
                label: existingLines[existingIdx]?.label,
                moveQuality: existingLines[existingIdx]?.moveQuality,
              };
              const nextLines = [...existingLines];
              if (existingIdx === -1) nextLines.push(nextLine);
              else nextLines[existingIdx] = nextLine;
              return {
                ...prev,
                [anchorKeyValue]: {
                  anchor: activeAnchor,
                  baseFen: existingGroup?.baseFen ?? activeBaseFen,
                  lines: nextLines,
                },
              };
            });
          }
        }
        const nextBranchCursor = branchCursorRef.current + 1;
        branchCursorRef.current = nextBranchCursor;
        setBranchCursor(nextBranchCursor);
        setBoardFromChessRef.current?.();
      }
    },
    [
      openVariationLine,
      playMoveSound,
      syncRevealBoardImmediate,
      getExpectedMainlineMove,
      branchAnchor,
      branchBaseFen,
      fullGameCursor,
      fullGameStartPly,
      fullGameMoves,
      fullGameFens,
      branchMoves,
      branchLineId,
      recordVariationNotationCursor,
      savedVariations,
    ],
  );

  const handlePromotionSelect = useCallback(
    (piece: PromotionPiece) => {
      if (!promotionRequest) return;
      const pending = promotionRequest;
      setPromotionRequest(null);
      handleBoardAfter(pending.from, pending.to, piece);
    },
    [handleBoardAfter, promotionRequest],
  );

  const handlePromotionCancel = useCallback(() => {
    setPromotionRequest(null);
  }, []);

  useEffect(() => {
    if (!boardRef.current || cgRef.current) return;

    const config: ChessgroundConfig = {
      fen: chessRef.current.fen(),
      orientation: boardOrientation,
      turnColor: getTurnColor(),
      blockTouchScroll: true,
      trustAllEvents: false,
      drawable: STOCKFISH_BEST_MOVE_DRAWABLE,
      movable: {
        free: false,
        color: undefined,
        dests: new Map(),
        showDests: true,
        events: {
          after: (orig, dest, metadata) =>
            handleBoardAfter(
              orig,
              dest,
              normalizePromotionPiece(
                (metadata as { promotion?: string } | undefined)?.promotion,
              ),
              {
                ctrlKey: Boolean(
                  (metadata as { ctrlKey?: boolean } | undefined)?.ctrlKey,
                ),
              },
            ),
        },
      },
      premovable: { enabled: false },
      draggable: {
        enabled: false,
        distance: 3,
        autoDistance: true,
        showGhost: true,
      },
      selectable: { enabled: false },
      highlight: { lastMove: true },
    };
    cgRef.current = Chessground(boardRef.current, config);
    setBoardFromChess();
  }, [getTurnColor, boardOrientation, setBoardFromChess, handleBoardAfter]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const xlMedia = window.matchMedia("(min-width: 1280px)");
    const resizeHandleMedia = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      setIsXlUp(xlMedia.matches);
      setIsResizeHandleViewportUp(resizeHandleMedia.matches);
    };
    sync();

    const legacyXl = xlMedia as MediaQueryList & {
      addListener?: (listener: (event: MediaQueryListEvent) => void) => void;
      removeListener?: (listener: (event: MediaQueryListEvent) => void) => void;
    };
    const legacyResizeHandle = resizeHandleMedia as MediaQueryList & {
      addListener?: (listener: (event: MediaQueryListEvent) => void) => void;
      removeListener?: (listener: (event: MediaQueryListEvent) => void) => void;
    };

    if (
      typeof xlMedia.addEventListener === "function" &&
      typeof resizeHandleMedia.addEventListener === "function"
    ) {
      xlMedia.addEventListener("change", sync);
      resizeHandleMedia.addEventListener("change", sync);
      return () => {
        xlMedia.removeEventListener("change", sync);
        resizeHandleMedia.removeEventListener("change", sync);
      };
    }

    legacyXl.addListener?.(sync);
    legacyResizeHandle.addListener?.(sync);
    return () => {
      legacyXl.removeListener?.(sync);
      legacyResizeHandle.removeListener?.(sync);
    };
  }, []);

  useEffect(() => {
    if (isGuestTrialSession) return;
    // Prime progression sync/account scope early so a cross-account local reset,
    // if needed, happens before the user invests time in this session.
    requestProgressionCloudSync(0);
  }, [isGuestTrialSession]);

  useEffect(() => {
    if (!boardShellRef.current || !sidePanelRef.current) return;
    const boardShell = boardShellRef.current;
    const panel = sidePanelRef.current;
    const syncHeight = () => {
      if (!isXlUp) {
        panel.style.height = "";
        panel.style.maxHeight = "";
        return;
      }
      const rect = boardShell.getBoundingClientRect();
      if (rect.height > 0) {
        const height = Math.floor(rect.height);
        panel.style.height = `${height}px`;
        panel.style.maxHeight = `${height}px`;
      }
    };
    syncHeight();
    const observer = new ResizeObserver(() => syncHeight());
    observer.observe(boardShell);
    return () => {
      observer.disconnect();
      if (!isXlUp) {
        panel.style.height = "";
        panel.style.maxHeight = "";
      }
    };
  }, [isXlUp]);

  useEffect(() => {
    if (!cgRef.current || !boardFen) return;

    const canMovePlay =
      phase === "play" &&
      ((chessRef.current.turn() === "w" && playerColor === "white") ||
        (chessRef.current.turn() === "b" && playerColor === "black"));
    const activeChess =
      phase === "reveal"
        ? (() => {
            if (branchMode && branchChessRef.current) return branchChessRef.current;
            const revealChess = new Chess();
            revealChess.load(boardFen);
            return revealChess;
          })()
        : chessRef.current;
    const branchTurnColor: PlayerColor = activeChess.turn() === "w" ? "white" : "black";
    const canMoveBranch = phase === "reveal";
    const canMove = canMovePlay || canMoveBranch;
    const movableDests = canMovePlay
      ? toDests(chessRef.current)
      : canMoveBranch
        ? toDests(activeChess)
        : new Map();

    const shouldSkipConfigSync =
      skipNextBoardConfigSyncRef.current && lastImperativeBoardFenRef.current === boardFen;

    if (shouldSkipConfigSync) {
      skipNextBoardConfigSyncRef.current = false;
      lastImperativeBoardFenRef.current = null;
    } else {
      cgRef.current.set({
        fen: boardFen,
        orientation: boardOrientation,
        turnColor: getTurnColor(),
        blockTouchScroll: true,
        trustAllEvents: false,
        drawable: quickPlayDrawableConfig(phase === "play"),
        movable: {
          free: false,
          color: canMove ? (canMovePlay ? playerColor : branchTurnColor) : undefined,
          dests: movableDests,
          showDests: true,
          events: {
            after: (orig, dest, metadata) =>
              handleBoardAfter(
                orig,
                dest,
                normalizePromotionPiece(
                  (metadata as { promotion?: string } | undefined)?.promotion,
                ),
                {
                  ctrlKey: Boolean(
                    (metadata as { ctrlKey?: boolean } | undefined)?.ctrlKey,
                  ),
                },
              ),
          },
        },
        premovable: { enabled: false },
        draggable: {
          enabled: canMove,
          distance: 3,
          autoDistance: true,
          showGhost: true,
        },
        selectable: { enabled: canMove },
        lastMove: lastMoveRef.current ?? undefined,
      });
    }
  }, [
    boardFen,
    phase,
    playerColor,
    getTurnColor,
    boardOrientation,
    branchMode,
    handleBoardAfter,
  ]);

  useEffect(() => {
    if (!cgRef.current || !boardFen) return;
    if (phase === "reveal" && activeUserTrialDivergencePreview) {
      cgRef.current.setAutoShapes([
        {
          orig: activeUserTrialDivergencePreview.originalMove.from as Key,
          dest: activeUserTrialDivergencePreview.originalMove.to as Key,
          brush: QUICK_PLAY_ORIGINAL_FORK_BRUSH,
        },
        {
          orig: activeUserTrialDivergencePreview.userTrialMove.from as Key,
          dest: activeUserTrialDivergencePreview.userTrialMove.to as Key,
          brush: QUICK_PLAY_USER_LINE_FORK_BRUSH,
        },
      ]);
      return;
    }
    if (
      phase === "reveal" &&
      revealAnalysisLens === "stockfish" &&
      analysisEnabled &&
      quickPlaySettings.showBestMoveArrow &&
      analysisFrame &&
      analysisFrame.fen === boardFen &&
      analysisFrame.bestMoveUci
    ) {
      const parsed = uciToMove(analysisFrame.bestMoveUci);
      if (parsed) {
        cgRef.current.setAutoShapes([
          {
            orig: parsed.from as Key,
            dest: parsed.to as Key,
            brush: STOCKFISH_BEST_MOVE_BRUSH,
          },
        ]);
        return;
      }
    }
    cgRef.current.setAutoShapes([]);
  }, [
    boardFen,
    phase,
    branchMode,
    revealAnalysisLens,
    analysisEnabled,
    analysisFrame,
    activeUserTrialDivergencePreview,
    quickPlaySettings.showBestMoveArrow,
  ]);

  useEffect(() => {
    if (phase !== "play") return;
    clearBoardShapes();
    if (typeof window === "undefined") return;
    const frame = window.requestAnimationFrame(() => {
      clearBoardShapes();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [phase, index, clearBoardShapes]);

  const handleReset = useCallback(() => {
    setResetsRemaining((previous) => {
      const next = consumeResetChance(previous);
      if (next === previous) return previous;
      clearBoardShapes();
      void initializePosition({ preserveResetCounter: true });
      return next;
    });
  }, [clearBoardShapes, initializePosition]);

  const handleEndLineEarly = useCallback(async () => {
    if (phaseRef.current !== "play") return;
    if (!quickPlaySettings.allowEarlyStop) return;
    if (userMoveCountRef.current > 0) return;
    if (enginePendingMove || isBusyRef.current) return;
    isBusyRef.current = true;
    lockBoard();
    await finalizeLineToSummary(chessRef.current, "finish_now");
  }, [enginePendingMove, finalizeLineToSummary, lockBoard, quickPlaySettings.allowEarlyStop]);

  const updateQuickPlaySettings = useCallback((patch: Partial<QuickPlaySettings>) => {
    const merged = writeQuickPlaySettings(patch);
    setQuickPlaySettings(merged);
  }, []);

  const handleToggleBoardFlip = useCallback(() => {
    updateQuickPlaySettings({ boardFlipped: !quickPlaySettings.boardFlipped });
  }, [quickPlaySettings.boardFlipped, updateQuickPlaySettings]);

  const restoreMainLineBoard = useCallback(
    (targetPly?: number | null, options?: { playSound?: boolean }) => {
      if (!fullGameFens.length) return;
      const cursorCandidate = targetPly ?? fullGameCursor;
      if (cursorCandidate === null) return;
      const resolvedCursor = Math.max(0, Math.min(cursorCandidate, fullGameFens.length - 1));
      const nextFen = fullGameFens[resolvedCursor];
      const move = resolvedCursor > 0 ? fullGameMoves[resolvedCursor - 1] : undefined;
      if (options?.playSound && move) {
        const isCapture = /x/.test(move.san);
        const isCheck = /[+#]$/.test(move.san);
        const soundType: MoveSoundType = isCheck ? "check" : isCapture ? "capture" : "move";
        playMoveSound(soundType);
      }
      syncRevealBoardImmediate(nextFen, move);
      setFullGameCursor((prev) => (prev === resolvedCursor ? prev : resolvedCursor));
      setBoardFen(nextFen);
    },
    [fullGameCursor, fullGameFens, fullGameMoves, playMoveSound, syncRevealBoardImmediate],
  );

  const buildBranchBoard = useCallback(
    (targetCursor: number) => {
      const sourceBaseFen = branchBaseFenRef.current ?? branchBaseFen;
      const sourceMoves = branchMovesRef.current;
      if (!sourceBaseFen) return null;
      const chess = new Chess();
      chess.load(sourceBaseFen);
      const cappedCursor = Math.min(Math.max(targetCursor, 0), sourceMoves.length);
      for (let i = 0; i < cappedCursor; i += 1) {
        const move = sourceMoves[i];
        if (!move) break;
        chess.move({ from: move.from, to: move.to, promotion: move.promotion ?? undefined });
      }
      return { chess, cappedCursor, moves: sourceMoves };
    },
    [branchBaseFen],
  );

  const switchBranchLineAtCursor = useCallback(
    (targetCursor: number) => {
      const activeAnchor = branchAnchorRef.current ?? branchAnchor;
      const activeLineId = branchLineIdRef.current ?? branchLineId;
      if (!activeAnchor || !activeLineId || targetCursor <= 0) return;

      const activeMoves = branchMovesRef.current;
      const group = savedVariations[anchorKey(activeAnchor)];
      if (!group || activeMoves.length < targetCursor) return;

      const matchingLines = group.lines.filter((line) => {
        if (line.id === activeLineId) return false;
        if (line.moves.length < targetCursor) return false;
        for (let idx = 0; idx < targetCursor; idx += 1) {
          const activeMove = activeMoves[idx];
          const candidateMove = line.moves[idx];
          if (!activeMove || !candidateMove || !moveEquals(activeMove, candidateMove)) {
            return false;
          }
        }
        return true;
      });
      if (!matchingLines.length) return;

      const preferred = matchingLines.find((line) => line.kind === "user_trial") ?? matchingLines[0];
      if (!preferred) return;

      branchLineIdRef.current = preferred.id;
      branchMovesRef.current = preferred.moves;
      branchBaseFenRef.current = group.baseFen;
      setBranchLineId(preferred.id);
      setBranchMoves(preferred.moves);
      setBranchBaseFen(group.baseFen);
    },
    [branchAnchor, branchLineId, savedVariations],
  );

  const handleReturnToGameLine = useCallback(() => {
    const activeAnchor = branchAnchorRef.current ?? branchAnchor;
    const anchorPly = activeAnchor?.section === "fullgame" ? activeAnchor.ply : null;
    transitionNotationToMainline("return_to_mainline");
    setAutoReveal(false);
    restoreMainLineBoard(anchorPly, { playSound: true });
  }, [branchAnchor, restoreMainLineBoard, transitionNotationToMainline]);

  const handleBranchJump = useCallback(
    (targetCursor: number) => {
      if (targetCursor <= 0) {
        handleReturnToGameLine();
        return;
      }
      switchBranchLineAtCursor(targetCursor);
      const built = buildBranchBoard(targetCursor);
      if (!built) return;
      const prev = built.cappedCursor > 0 ? built.moves[built.cappedCursor - 1] : undefined;
      const activeAnchor = branchAnchorRef.current ?? branchAnchor;
      const activeLineId = branchLineIdRef.current ?? branchLineId;
      syncRevealBoardImmediate(built.chess.fen(), prev);
      branchChessRef.current = built.chess;
      branchModeRef.current = true;
      branchCursorRef.current = built.cappedCursor;
      setBranchMode(true);
      setBranchCursor(built.cappedCursor);
      if (activeAnchor) {
        recordVariationNotationCursor({
          anchor: activeAnchor,
          lineId: activeLineId,
          cursor: built.cappedCursor,
          lineLength: built.moves.length,
        });
      }
      setBoardFen(built.chess.fen());
      if (prev) {
        const isCapture = /x/.test(prev.san);
        const isCheck = /[+#]$/.test(prev.san);
        const soundType: MoveSoundType = isCheck
          ? "check"
          : isCapture
            ? "capture"
            : "move";
        playMoveSound(soundType);
      }
    },
    [
      branchAnchor,
      branchLineId,
      buildBranchBoard,
      handleReturnToGameLine,
      playMoveSound,
      recordVariationNotationCursor,
      switchBranchLineAtCursor,
      syncRevealBoardImmediate,
    ],
  );

  const handleBranchPrev = useCallback(() => {
    if (branchCursorRef.current <= 1) {
      handleReturnToGameLine();
      return;
    }
    handleBranchJump(branchCursorRef.current - 1);
  }, [handleBranchJump, handleReturnToGameLine]);

  const handleBranchNext = useCallback(() => {
    handleBranchJump(branchCursorRef.current + 1);
  }, [handleBranchJump]);

  const handleDeleteBranchLine = useCallback(
    (target?: { anchor: BranchAnchor; lineId: string }) => {
      const deletingAnchor = target?.anchor ?? branchAnchor;
      const deletingLineId = target?.lineId ?? branchLineId;
      if (!deletingAnchor || !deletingLineId) return;

      const deletingKey = anchorKey(deletingAnchor);
      setSavedVariations((prev) => {
        const group = prev[deletingKey];
        if (!group) return prev;
        const remaining = group.lines.filter((line) => line.id !== deletingLineId);
        const next = { ...prev };
        if (remaining.length === 0) {
          delete next[deletingKey];
        } else {
          next[deletingKey] = { ...group, lines: remaining };
        }
        return next;
      });

      setUserTrialQualityByLineId((prev) => {
        if (!(deletingLineId in prev)) return prev;
        const next = { ...prev };
        delete next[deletingLineId];
        return next;
      });
      setUserTrialQualityKeyByLineId((prev) => {
        if (!(deletingLineId in prev)) return prev;
        const next = { ...prev };
        delete next[deletingLineId];
        return next;
      });
      setUserTrialMoveDetailsByLineId((prev) => {
        if (!(deletingLineId in prev)) return prev;
        const next = { ...prev };
        delete next[deletingLineId];
        return next;
      });

      const deletingActiveLine =
        branchAnchor !== null &&
        branchLineId !== null &&
        branchLineId === deletingLineId &&
        anchorKey(branchAnchor) === deletingKey;
      if (!deletingActiveLine) return;

      transitionNotationToMainline("return_to_mainline");
      restoreMainLineBoard(deletingAnchor.ply, { playSound: true });
    },
    [branchAnchor, branchLineId, restoreMainLineBoard, transitionNotationToMainline],
  );

  const handleOpenVariationMove = useCallback(
    (anchor: BranchAnchor, lineId: string, cursor: number) => {
      openVariationLine(anchor, lineId, cursor);
    },
    [openVariationLine],
  );

  const handleContinue = useCallback(() => {
    if (!position) return;
    const revealPosition = position;
    setAutoReveal(quickPlaySettings.autoPlayMasterLine);
    phaseRef.current = "reveal";
    setPhase("reveal");
    const lessonId = sessionSource?.lessonId ?? null;
    syncQuickPlayLessonResumeSnapshot({
      lessonId,
      positionId: revealPosition.id,
      index,
      phase: "reveal",
      resetsRemaining,
      initialized: true,
    });
    scrollPageTopInstant();
    setBoardFen(revealPosition.fen);
    lastMoveRef.current = undefined;

    reviewAbortControllerRef.current?.abort();
    reviewAbortControllerRef.current = null;
    setAnalysisEnabled(analysisEnabledPreferenceRef.current);
    cancelRevealAnalysisWork();
    const previousSnapshot = analysisScoreDisplayRef.current;
    const persistedRevealSeed = readPersistedAnalysis(revealPosition.fen, evalMoveTimeMs);
    const revealSeedScoreCp =
      startEvalCpRef.current ??
      (revealPosition.starting_eval !== null && revealPosition.starting_eval !== undefined
        ? Math.round(revealPosition.starting_eval * 100)
        : persistedRevealSeed?.scoreCp ?? previousSnapshot?.score ?? null);
    analysisScoreDisplayRef.current = {
      fen: revealPosition.fen,
      previousFen: previousBoardFenRef.current,
      score: revealSeedScoreCp,
      depth: persistedRevealSeed?.depthReached ?? previousSnapshot?.depth ?? null,
      mateIn: persistedRevealSeed?.mateIn ?? null,
      multiPv: (persistedRevealSeed?.multiPv ?? previousSnapshot?.multiPv ?? []).slice(
        0,
        evalMultiPv,
      ),
    };
    setAnalysisFrame(null);
    setAnalysisHasLoadedOnce(false);
    setFullGameMoves([]);
    setFullGameFens([]);
    setFullGameStartPly(0);
    setFullGameError(null);
    setRevealContextLoading(true);
    setFullGameCursor(null);
    transitionNotationToMainline("mainline");
    setSavedVariations({});
    branchChessRef.current = null;
    setUserTrialInjected(false);
    setUserTrialQualityByLineId({});
    setUserTrialQualityKeyByLineId({});
    setUserTrialMoveDetailsByLineId({});
    userTrialQualityInFlightRef.current.clear();
    didAutoScrollRevealRef.current = false;

    revealLoadTokenRef.current += 1;
    const revealLoadToken = revealLoadTokenRef.current;

    void (async () => {
      try {
        const revealContext =
          revealContextCacheRef.current.get(revealPosition.id) ??
          (await fetchRevealContext(revealPosition.id));
        if (revealLoadTokenRef.current !== revealLoadToken) return;

        const resolvedPosition: PositionRow = {
          ...revealPosition,
          full_game_pgn: revealContext?.full_game_pgn ?? revealPosition.full_game_pgn ?? null,
          event: revealContext?.event ?? revealPosition.event ?? null,
          year: revealContext?.year ?? revealPosition.year ?? null,
          result: revealContext?.result ?? revealPosition.result ?? null,
          master_name: revealContext?.master_name ?? revealPosition.master_name ?? null,
          opponent_name: revealContext?.opponent_name ?? revealPosition.opponent_name ?? null,
          position_context:
            revealContext?.position_context ?? revealPosition.position_context ?? null,
          conclusion: revealContext?.conclusion ?? revealPosition.conclusion ?? null,
        };

        const rawPgn = resolvedPosition.full_game_pgn?.trim() ?? "";
        if (!rawPgn) {
          setFullGameError(quickPlayText.fullGameUnavailable);
          return;
        }

        const resultMatch = rawPgn.match(/\b(1-0|0-1|1\/2-1\/2|\*)\b/);
        const resultValue =
          (resolvedPosition.result && resolvedPosition.result.trim()) || resultMatch?.[1] || "*";
        const movesOnly = rawPgn.replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, "").trim();
        const headers = [
          `[Event "${resolvedPosition.event ?? ""}"]`,
          `[Site ""]`,
          `[Date "${resolvedPosition.year ? `${resolvedPosition.year}.??.??` : "????.??.??"}"]`,
          `[Round "?"]`,
          `[White "${resolvedPosition.master_name ?? "White"}"]`,
          `[Black "${resolvedPosition.opponent_name ?? "Black"}"]`,
          `[Result "${resultValue}"]`,
        ].join("\n");
        const normalizedPgn = `${headers}\n\n${movesOnly} ${resultValue}`.trim();

        const tryLoadPgn = (pgn: string) => {
          try {
            const chess = new Chess();
            chess.loadPgn(pgn);
            return chess.history().length > 0 ? chess : null;
          } catch {
            return null;
          }
        };

        const fullGameChess = tryLoadPgn(rawPgn) || tryLoadPgn(normalizedPgn);

        if (!fullGameChess) {
          setFullGameError("Full game PGN could not be parsed.");
          return;
        }

        const history = fullGameChess.history({ verbose: true }) as Move[];
        const fullMoves: FullGameMove[] = history.map((move) => ({
          san: move.san,
          from: move.from,
          to: move.to,
          promotion: move.promotion ?? null,
        }));

        const normalizeFen = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
        const targetFen = normalizeFen(revealPosition.fen);

        const scanChess = new Chess();
        let startPly = 0;
        if (normalizeFen(scanChess.fen()) !== targetFen) {
          for (let i = 0; i < fullMoves.length; i += 1) {
            const move = fullMoves[i];
            scanChess.move({ from: move.from, to: move.to, promotion: move.promotion ?? undefined });
            if (normalizeFen(scanChess.fen()) === targetFen) {
              startPly = i + 1;
              break;
            }
          }
        }

        if (startPly === 0 && normalizeFen(scanChess.fen()) !== targetFen) {
          setFullGameError("Full game does not reach this position.");
        }

        setFullGameMoves(fullMoves);
        setFullGameStartPly(startPly);
        setFullGameCursor(startPly);

        const fensForFullGame: string[] = [];
        const replayChess = new Chess();
        fensForFullGame.push(replayChess.fen());
        fullMoves.forEach((move) => {
          replayChess.move({ from: move.from, to: move.to, promotion: move.promotion ?? undefined });
          fensForFullGame.push(replayChess.fen());
        });
        setFullGameFens(fensForFullGame);
        setBoardFen(fensForFullGame[startPly] ?? revealPosition.fen);
        const lastMove = startPly > 0 ? fullMoves[startPly - 1] : undefined;
        lastMoveRef.current = lastMove ? [lastMove.from as Key, lastMove.to as Key] : undefined;

        if (userTrialMoves.length > 0 && !userTrialInjected) {
          const trialId = `user_trial:${revealPosition.id ?? index}`;
          const cachedQuality = userTrialQualityByLineId[trialId];
          const trialVariation = buildNaturalUserTrialVariation({
            startPly,
            fullGameMoves: fullMoves,
            fullGameFens: fensForFullGame,
            fallbackBaseFen: revealPosition.fen,
            userTrialMoves,
            lineId: trialId,
            moveQuality: cachedQuality,
          });
          if (!trialVariation) {
            setUserTrialInjected(true);
            return;
          }
          const trialKey = anchorKey(trialVariation.anchor);
          setSavedVariations((prev) => {
            const group = prev[trialKey];
            const existingLines = group?.lines ?? [];
            const line: VariationLine = {
              id: trialVariation.lineId,
              moves: trialVariation.moves,
              kind: "user_trial",
              label: quickPlayText.yourLine,
              moveQuality:
                trialVariation.moveQuality &&
                trialVariation.moveQuality.length === trialVariation.moves.length
                  ? trialVariation.moveQuality
                  : Array.from({ length: trialVariation.moves.length }, () => "neutral"),
            };
            const existingIdx = existingLines.findIndex((entry) => entry.id === trialVariation.lineId);
            const nextLines = [...existingLines];
            if (existingIdx === -1) {
              nextLines.push(line);
            } else {
              nextLines[existingIdx] = line;
            }
            const nextGroup: VariationGroup = {
              anchor: trialVariation.anchor,
              baseFen: group?.baseFen ?? trialVariation.baseFen,
              lines: nextLines,
            };
            if (
              group &&
              group.baseFen === nextGroup.baseFen &&
              group.anchor.ply === nextGroup.anchor.ply &&
              group.anchor.section === nextGroup.anchor.section &&
              areVariationLinesEquivalent(group.lines, nextGroup.lines)
            ) {
              return prev;
            }
            return {
              ...prev,
              [trialKey]: nextGroup,
            };
          });
          setUserTrialInjected(true);
        }
      } catch {
        if (revealLoadTokenRef.current !== revealLoadToken) return;
        setFullGameError(quickPlayText.fullGameUnavailable);
      } finally {
        if (revealLoadTokenRef.current === revealLoadToken) {
          setRevealContextLoading(false);
        }
      }
    })();
  }, [
    fetchRevealContext,
    index,
    resetsRemaining,
    position,
    sessionSource?.lessonId,
    quickPlaySettings.autoPlayMasterLine,
    userTrialMoves,
    userTrialInjected,
    userTrialQualityByLineId,
    quickPlayText.yourLine,
    quickPlayText.fullGameUnavailable,
    cancelRevealAnalysisWork,
    evalMoveTimeMs,
    evalMultiPv,
    transitionNotationToMainline,
  ]);

  useEffect(() => {
    if (!resumeRevealPositionId) return;
    const resumePositionExists = positions.some(
      (entry) => entry.id === resumeRevealPositionId,
    );
    if (!resumePositionExists) {
      if (!lessonAttemptResolved) return;
      const lessonId = sessionSource?.lessonId ?? null;
      if (lessonId) {
        const storedAttempt = readLessonAttemptSnapshot(lessonId);
        const hasResumePosition = storedAttempt?.positions.some(
          (entry) => entry.id === resumeRevealPositionId,
        );
        if (storedAttempt && hasResumePosition) {
          setLessonAttemptPositions(storedAttempt.positions);
          return;
        }
      }
      setResumeRevealPayload(null);
      setResumeRevealPositionId(null);
      return;
    }
    if (phase !== "play") return;
    if (!position) return;
    if (resumeRevealPositionId !== position.id) return;
    if (resumeRevealPayload && resumeRevealPayload.positionId === position.id) {
      const currentMoves = toVariationMoves(userTrialMoves);
      const sanitizedPayload = takeLegalMovePrefix(position.fen, resumeRevealPayload.userTrialMoves);
      const payloadMoves = toVariationMoves(sanitizedPayload);
      if (!areVariationSequencesEqual(currentMoves, payloadMoves)) {
        setUserTrialMoves(sanitizedPayload);
        setUserTrialInjected(false);
        return;
      }
    }
    if (enginePendingMove) return;
    handleContinue();
    setResumeRevealPayload(null);
    setResumeRevealPositionId(null);
  }, [
    resumeRevealPositionId,
    positions,
    lessonAttemptResolved,
    sessionSource?.lessonId,
    resumeRevealPayload,
    phase,
    position,
    userTrialMoves,
    enginePendingMove,
    handleContinue,
  ]);

  const handleNextPosition = useCallback(() => {
    if (phaseRef.current === "done" || scoringFailed || summaryScoringPending) return;
    if (recordActivationMilestone("position_completed")) {
      void syncActivationMilestones().catch(() => undefined);
    }
    revealLoadTokenRef.current += 1;
    setRevealContextLoading(false);
    setAutoReveal(false);
    clearBoardShapes();
    cancelRevealAnalysisWork();
    const lessonId = sessionSource?.lessonId ?? null;
    if (lessonId) {
      clearLessonResumeArtifacts(lessonId);
      setResumeRevealPayload(null);
      setResumeRevealPositionId(null);
      pendingHydratedResetsRemainingRef.current = null;
    }
    if (index + 1 >= positions.length) {
      if (lessonId) {
        clearLessonAttemptSnapshot(lessonId);
      }
      const completedRecords = puzzleRecordsRef.current;
      const nextSetSummary = buildQuickPlaySetSummary(completedRecords, positions.length);
      setSetSummary(nextSetSummary);
      if (sessionSource?.ratingSparring && completedRecords.length) {
        const sparringProgress = recordRatingSparringResult({
          sampledRating: sessionSource.ratingSparring.sampledRating,
          records: completedRecords.map((record) => ({
            decision: record.decision,
            userAccuracy: record.puzzleAccuracy,
            originalAccuracy: record.masterReferenceAccuracy ?? null,
            tier: record.tier,
          })),
        });
        setRatingSparringSetScore({
          earned: sparringProgress.outplayedDelta,
          currentScore: sparringProgress.outplayed,
          goal: resolveRatingSparringGoal(sparringProgress.outplayed),
        });
        void incrementRatingSparringCloudProgress({
          bucket: sparringProgress.bucket,
          outplayedDelta: sparringProgress.outplayedDelta,
          attemptsDelta: sparringProgress.attemptsDelta,
        });
      } else {
        setRatingSparringSetScore(null);
      }
      if (sessionSource?.lessonId && completedRecords.length === positions.length) {
        const starsEarned = computeLessonStarsFromAccuracy(nextSetSummary.setAccuracy);
        const progressEntry = recordTrainingPathLessonResult({
          lessonId: sessionSource.lessonId,
          accuracy: nextSetSummary.setAccuracy,
        });
        setLessonCompletionStars({
          earned: starsEarned,
          best: progressEntry.bestStars,
        });
      } else {
        setLessonCompletionStars(null);
      }
      const reviewQueueMode = resolveReviewQueueMode(sessionSource?.setId);
      let cleanupSummary: {
        attempted: number;
        positive: number;
        negative: number;
        queueMode: WeakQueueMode;
      } | null = null;
      if (reviewQueueMode && !isGuestTrialSession && completedRecords.length) {
        let positive = 0;
        completedRecords.forEach((record) => {
          const normalizedAccuracy = Number.isFinite(record.puzzleAccuracy)
            ? Math.max(0, Math.min(100, record.puzzleAccuracy))
            : 0;
          recordReviewOutcome({
            positionId: record.positionId,
            queueMode: reviewQueueMode,
            accuracy: normalizedAccuracy,
          });
          if (normalizedAccuracy >= 85) {
            positive += 1;
          }
        });
        cleanupSummary = {
          attempted: completedRecords.length,
          positive,
          negative: Math.max(0, completedRecords.length - positive),
          queueMode: reviewQueueMode,
        };
        setQueueCleanupSummary(cleanupSummary);
      } else {
        setQueueCleanupSummary(null);
      }
      const sessionPositions = positions.map((position) => ({
        id: position.id,
        fen: position.fen,
        opening_name: position.opening_name ?? null,
        year: position.year ?? null,
        master_name: position.master_name,
        phase: position.phase,
        difficulty: position.difficulty,
      }));
      if (!isGuestTrialSession && completedRecords.length) {
        const recentSessions = readTrainingSessions();

        const recommendation = deriveFocusRecommendation({
          positions: sessionPositions,
          puzzleRecords: completedRecords,
          setSummary: nextSetSummary,
          recentSessions: recentSessions.map((session) => ({
            createdAt: session.createdAt,
            setAccuracy: session.setAccuracy,
            openingStats: session.openingStats,
            eraStats: session.eraStats ?? [],
            difficultyStats: session.difficultyStats ?? [],
          })),
        });
        setFocusRecommendation(recommendation);
        if (recommendation) {
          writeTrainingFocus(recommendation);
        } else {
          clearTrainingFocus();
        }

        const positionById = new Map(sessionPositions.map((entry) => [entry.id, entry]));
        if (!reviewQueueMode) {
          completedRecords.forEach((record) => {
            const weakRecord =
              record.decision?.verdict === "worse" ||
              record.puzzleAccuracy < 60 ||
              (record.worstMove?.winPercentLoss ?? 0) >= INACCURACY_WIN_DROP;
            if (!weakRecord) return;
            const source = positionById.get(record.positionId);
            const fingerprint = source ? classifyPositionFingerprint(source.fen) : null;
            upsertWeakPosition({
              positionId: record.positionId,
              accuracy: record.puzzleAccuracy,
              fingerprintSlug: fingerprint?.slug ?? null,
            });
          });
        }

        const persistedSessionMode: TrainingSessionMode =
          sessionSource?.mode === "set" || sessionSource?.mode === "focus"
            ? sessionSource.mode
            : "quick_play";
        const sessionEntry = {
          scoreVersion: 2 as const,
          id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: Date.now(),
          mode: persistedSessionMode,
          setId: sessionSource?.setId ?? null,
          setTitle: sessionSource?.setTitle ?? null,
          setAccuracy: nextSetSummary.setAccuracy,
          completedPuzzles: nextSetSummary.completedPuzzles,
          topCriticalCount: nextSetSummary.topCriticalMoments.length,
          focus: recommendation
            ? {
                dimension: recommendation.dimension,
                label: recommendation.label,
              }
            : null,
          openingStats: computeOpeningFamilySessionStats({
            positions: sessionPositions,
            puzzleRecords: completedRecords,
          }),
          eraStats: computeEraSessionStats({
            positions: sessionPositions,
            puzzleRecords: completedRecords,
          }),
          difficultyStats: computeDifficultyBandSessionStats({
            positions: sessionPositions,
            puzzleRecords: completedRecords,
          }),
          fingerprintStats: computeFingerprintSessionStats({
            positions: sessionPositions,
            puzzleRecords: completedRecords,
          }),
          timingStats: summarizeSessionTiming([...puzzleTimingByIndexRef.current.values()]),
          queueCleanup: cleanupSummary
            ? {
                attempted: cleanupSummary.attempted,
                removed: cleanupSummary.positive,
                kept: cleanupSummary.negative,
              }
            : undefined,
        };
        appendTrainingSession(sessionEntry);
        recordDailyQuestSession(sessionEntry);
        requestProgressionCloudSync();
      } else {
        setFocusRecommendation(null);
      }

      phaseRef.current = "done";
      setPhase("done");
      return;
    }
    phaseRef.current = "play";
    setPhase("play");
    setResetsRemaining(getInitialResetsRemaining());
    setIndex((prev) => prev + 1);
  }, [cancelRevealAnalysisWork, clearBoardShapes, index, isGuestTrialSession, positions, sessionSource, scoringFailed, summaryScoringPending]);

  const canRevealPrev = useMemo(() => {
    if (phase !== "reveal") return false;
    if (branchMode) return branchCursor > 0;
    return fullGameCursor !== null && fullGameCursor > 0;
  }, [phase, branchMode, branchCursor, fullGameCursor]);

  const canRevealNext = useMemo(() => {
    if (phase !== "reveal") return false;
    if (branchMode) return branchCursor < branchMoves.length;
    return (
      fullGameCursor !== null &&
      fullGameFens.length > 0 &&
      fullGameCursor < fullGameFens.length - 1
    );
  }, [phase, branchMode, branchCursor, branchMoves.length, fullGameCursor, fullGameFens.length]);

  const canRevealFirst = useMemo(() => {
    if (phase !== "reveal") return false;
    if (branchMode) return branchCursor > 0;
    return fullGameCursor !== null && fullGameCursor > 0;
  }, [phase, branchMode, branchCursor, fullGameCursor]);

  const canRevealLast = useMemo(() => {
    if (phase !== "reveal") return false;
    if (branchMode) return branchCursor < branchMoves.length;
    return (
      fullGameCursor !== null &&
      fullGameFens.length > 0 &&
      fullGameCursor < fullGameFens.length - 1
    );
  }, [phase, branchMode, branchCursor, branchMoves.length, fullGameCursor, fullGameFens.length]);

  const handleRestart = useCallback(() => {
    if (typeof window !== "undefined") {
      if (sessionSource?.mode === "guest_trial") {
        window.location.href = "/dashboard";
        return;
      }
      if (sessionSource?.mode === "custom_pgn") {
        window.location.href = sessionSource.ratingSparring
          ? "/train/rating-sparring"
          : "/train/your-games";
        return;
      }
      const restartLessonId = resolveLessonRestartId(sessionSource);
      if (restartLessonId) {
        markLessonEscapeReset(restartLessonId);
        clearLessonContinuitySnapshots(restartLessonId);
        window.location.href = buildLessonRestartHref({
          lessonId: restartLessonId,
          currentHref: window.location.href,
        });
        return;
      }
      if (sessionSource?.mode === "set" && sessionSource.setId) {
        window.location.href = "/dashboard";
        return;
      }
      if (sessionSource?.mode === "focus") {
        const reviewMode = resolveReviewQueueMode(sessionSource.setId);
        if (reviewMode) {
          window.location.href = resolveReviewRestartHref(sessionSource.setId);
          return;
        }
        window.location.href = sessionSource.setId === "fix-pack" ? "/train/fix-pack" : "/train/focus";
        return;
      }
      window.location.href = "/train/quick-play";
    }
  }, [sessionSource]);

  const handleBackToLanding = useCallback(() => {
    if (typeof window !== "undefined") {
      window.location.href = "/";
    }
  }, []);

  const handleExitToDestination = useCallback(
    (destination: string) => {
      if (typeof window === "undefined") return;
      if (isFinalRevealExit({ phase, index, positionsLength: positions.length })) {
        handleNextPosition();
        window.location.href = destination;
        return;
      }
      const lessonId = sessionSource?.lessonId ?? null;
      if (lessonId && shouldConfirmLessonExit({ lessonId, phase })) {
        const shouldLeave = window.confirm(LESSON_EXIT_CONFIRMATION_MESSAGE);
        if (!shouldLeave) return;
        markLessonEscapeReset(lessonId);
        clearLessonContinuitySnapshots(lessonId);
      }
      window.location.href = destination;
    },
    [handleNextPosition, index, phase, positions.length, sessionSource?.lessonId],
  );

  const handleBackToDashboard = useCallback(() => {
    handleExitToDestination(isGuestTrialSession ? "/" : "/dashboard");
  }, [handleExitToDestination, isGuestTrialSession]);

  const handleBackToStats = useCallback(() => {
    handleExitToDestination("/review-lab");
  }, [handleExitToDestination]);

  const handleBackToYourGames = useCallback(() => {
    handleExitToDestination(
      sessionSource?.ratingSparring ? "/train/rating-sparring" : "/train/your-games",
    );
  }, [handleExitToDestination, sessionSource?.ratingSparring]);

  useEffect(() => {
    if (phase !== "reveal") {
      evalBarLastPercentRef.current = 50;
    }
  }, [phase, index]);

  useEffect(() => {
    if (phase !== "reveal") {
      revealLoadTokenRef.current += 1;
      setRevealContextLoading(false);
    }
  }, [phase, index]);

  const handleSignUpFromTrial = useCallback(() => {
    if (typeof window !== "undefined") {
      window.location.href = "/auth/sign-up?next=%2Fdashboard";
    }
  }, []);

  const handleContinuePlan = useCallback(() => {
    if (typeof window !== "undefined") {
      window.location.href = "/train/focus";
    }
  }, []);

  const handleRunFixPack = useCallback(() => {
    if (typeof window !== "undefined") {
      window.location.href = "/train/fix-pack";
    }
  }, []);

  const handleRunSpacedReview = useCallback(() => {
    if (typeof window !== "undefined") {
      window.location.href = "/train/review-due?mode=active&limit=3&source=review_lab";
    }
  }, []);

  const handleSaveRevealToAnalysis = useCallback(async (scope: SaveScope = "position") => {
    if (!position) return;
    if (saveSnapshotInFlightRef.current) return;
    saveSnapshotInFlightRef.current = true;
    setSaveSnapshotPending(true);
    setSaveMenuOpen(false);
    const now = Date.now();
    const tryLoadPgn = (pgn: string) => {
      try {
        const chess = new Chess();
        chess.loadPgn(pgn);
        return chess.history().length > 0 ? chess : null;
      } catch {
        return null;
      }
    };
    const revealContext = revealContextCacheRef.current.get(position.id) ?? null;
    const rawPgn = revealContext?.full_game_pgn?.trim() ?? position.full_game_pgn?.trim() ?? "";
    const resultMatch = rawPgn.match(/\b(1-0|0-1|1\/2-1\/2|\*)\b/);
    const resultValue =
      (revealContext?.result && revealContext.result.trim()) ||
      (position.result && position.result.trim()) ||
      resultMatch?.[1] ||
      "*";
    const movesOnly = rawPgn.replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, "").trim();
    const normalizedPgn = rawPgn
      ? [
          `[Event "${revealContext?.event ?? position.event ?? ""}"]`,
          `[Site ""]`,
          `[Date "${(revealContext?.year ?? position.year) ? `${revealContext?.year ?? position.year}.??.??` : "????.??.??"}"]`,
          `[Round "?"]`,
          `[White "${revealContext?.master_name ?? position.master_name ?? "White"}"]`,
          `[Black "${revealContext?.opponent_name ?? position.opponent_name ?? "Black"}"]`,
          `[Result "${resultValue}"]`,
          "",
          `${movesOnly} ${resultValue}`.trim(),
        ].join("\n")
      : "";
    const parsedGame = rawPgn ? (tryLoadPgn(rawPgn) || tryLoadPgn(normalizedPgn)) : null;

    const puzzleRootFen =
      scope === "full_game" ? extractRootFenFromPgn(rawPgn || normalizedPgn) : position.fen;
    const baseMainline: FullGameMove[] =
      scope === "full_game"
        ? parsedGame
          ? (parsedGame.history({ verbose: true }) as Move[]).map((move) => ({
              san: move.san,
              from: move.from,
              to: move.to,
              promotion: move.promotion ?? null,
            }))
          : fullGameMoves
        : fullGameMoves.length > fullGameStartPly
          ? fullGameMoves.slice(fullGameStartPly)
          : userTrialMoves;
    const normalizedVariationGroups: AnalysisSnapshot["variationGroups"] = {};
    Object.values(savedVariations).forEach((group) => {
      const relativeAnchorPly =
        scope === "full_game"
          ? Math.max(0, group.anchor.ply)
          : Math.max(0, group.anchor.ply - fullGameStartPly);
      const validLines = group.lines
        .filter((line) => line.moves.length > 0)
        .map((line) => ({
          id: line.id,
          moves: line.moves,
        }));
      if (!validLines.length) return;
      normalizedVariationGroups[`ply:${relativeAnchorPly}`] = {
        anchorPly: relativeAnchorPly,
        lines: validLines,
      };
    });

    const annotations: AnalysisSnapshot["annotations"] = {};
    if (scope === "full_game" && parsedGame) {
      const replay = new Chess();
      try {
        replay.load(puzzleRootFen);
      } catch {
        replay.reset();
      }
      const fenToPly = new Map<string, number>();
      fenToPly.set(replay.fen(), 0);
      baseMainline.forEach((move, idx) => {
        const applied = replay.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion ?? undefined,
        });
        if (!applied) return;
        fenToPly.set(replay.fen(), idx + 1);
      });
      parsedGame.getComments().forEach((entry) => {
        const ply = fenToPly.get(entry.fen);
        if (!ply || ply <= 0) return;
        const text = entry.comment.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
        if (!text) return;
        annotations[`main:${ply}`] = text;
      });
    } else {
      inlineAnnotationsByPly.forEach((text, absolutePly) => {
        const relativePly = absolutePly - fullGameStartPly;
        if (relativePly <= 0) return;
        annotations[`main:${relativePly}`] = text;
      });
    }

    const snapshot: AnalysisSnapshot = {
      id: makeSnapshotId(),
      title: buildQuickSnapshotTitle({
        trainingSideName,
        mainlineMoves: baseMainline,
      }),
      createdAt: now,
      updatedAt: now,
      rootFen: puzzleRootFen,
      mainlineMoves: baseMainline,
      variationGroups: normalizedVariationGroups,
      annotations,
      cursor: { kind: "mainline", ply: 0 },
      orientation: boardOrientation,
      engineEnabled: false,
      analysisTargetDepth: revealBaselineTargetDepth,
      analysisMoveTimeMs: evalMoveTimeMs,
    };

    try {
      await saveAnalysisSnapshot(snapshot);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("analysis-snapshots-updated"));
      }
      noticeSeqRef.current += 1;
      setEphemeralNotice({
        id: noticeSeqRef.current,
        text:
          scope === "full_game"
            ? quickPlayText.saveSnapshotFullGameSuccess
            : quickPlayText.saveSnapshotPositionSuccess,
        tone: "success",
        expiresAt: Date.now() + 2500,
      });
    } catch {
      noticeSeqRef.current += 1;
      setEphemeralNotice({
        id: noticeSeqRef.current,
        text: quickPlayText.saveSnapshotFailed,
        tone: "info",
        expiresAt: Date.now() + 2500,
      });
    } finally {
      saveSnapshotInFlightRef.current = false;
      setSaveSnapshotPending(false);
    }
  }, [
    position,
    fullGameMoves,
    fullGameStartPly,
    userTrialMoves,
    savedVariations,
    inlineAnnotationsByPly,
    trainingSideName,
    boardOrientation,
    revealBaselineTargetDepth,
    evalMoveTimeMs,
    setSaveMenuOpen,
    quickPlayText.saveSnapshotFailed,
    quickPlayText.saveSnapshotFullGameSuccess,
    quickPlayText.saveSnapshotPositionSuccess,
  ]);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (!fullGameFens.length || fullGameCursor === null) return;
    if (!autoReveal) return;
    if (branchMode) return;
    if (fullGameCursor >= answerEndPly || fullGameCursor >= fullGameFens.length - 1) return;

    const timer = setTimeout(() => {
      const nextPly = Math.min(fullGameCursor + 1, answerEndPly, fullGameFens.length - 1);
      if (nextPly === fullGameCursor) {
        setAutoReveal(false);
        return;
      }
      const move = nextPly > 0 ? fullGameMoves[nextPly - 1] : undefined;
      if (move) {
        lastMoveRef.current = [move.from as Key, move.to as Key];
        const isCapture = /x/.test(move.san);
        const isCheck = /[+#]$/.test(move.san);
        const soundType: MoveSoundType = isCheck
          ? "check"
          : isCapture
            ? "capture"
            : "move";
        playMoveSound(soundType);
      }
      const nextFen = fullGameFens[nextPly];
      syncRevealBoardImmediate(nextFen, move);
      startTransition(() => {
        setBoardFen(nextFen);
        setFullGameCursor(nextPly);
        if (nextPly >= answerEndPly) {
          setAutoReveal(false);
        }
      });
    }, 800);

    return () => clearTimeout(timer);
  }, [
    phase,
    fullGameFens,
    fullGameCursor,
    fullGameMoves,
    autoReveal,
    playMoveSound,
    branchMode,
    answerEndPly,
    syncRevealBoardImmediate,
  ]);

  const handleFullGameJump = useCallback((plyIndex: number) => {
      if (!fullGameFens.length) return;
      const nextPly = Math.min(Math.max(plyIndex, 0), fullGameFens.length - 1);
      if (branchModeRef.current) {
        transitionNotationToMainline("return_to_mainline");
      }
      const nextFen = fullGameFens[nextPly];
      const move = nextPly > 0 ? fullGameMoves[nextPly - 1] : undefined;
      if (move) {
        const isCapture = /x/.test(move.san);
        const isCheck = /[+#]$/.test(move.san);
        const soundType: MoveSoundType = isCheck
          ? "check"
          : isCapture
            ? "capture"
            : "move";
        playMoveSound(soundType);
      }
      syncRevealBoardImmediate(nextFen, move);
      startTransition(() => {
        setAutoReveal(false);
        setFullGameCursor(nextPly);
        setBoardFen(nextFen);
      });
    },
    [fullGameFens, fullGameMoves, playMoveSound, syncRevealBoardImmediate, transitionNotationToMainline],
  );

  const handleRevealPrevAction = useCallback(() => {
    if (branchMode) {
      handleBranchPrev();
      return;
    }
    if (fullGameCursor === null || !fullGameFens.length) return;
    handleFullGameJump(Math.max(fullGameCursor - 1, 0));
  }, [
    branchMode,
    fullGameCursor,
    fullGameFens.length,
    handleBranchPrev,
    handleFullGameJump,
  ]);

  const handleRevealFirstAction = useCallback(() => {
    if (branchMode) {
      if (branchCursorRef.current <= 0) return;
      handleReturnToGameLine();
      return;
    }
    if (fullGameCursor === null || !fullGameFens.length) return;
    handleFullGameJump(0);
  }, [
    branchMode,
    fullGameCursor,
    fullGameFens.length,
    handleFullGameJump,
    handleReturnToGameLine,
  ]);

  const handleRevealNextAction = useCallback(() => {
    if (branchMode) {
      handleBranchNext();
      return;
    }
    if (fullGameCursor === null || !fullGameFens.length) return;
    const nextPly = Math.min(fullGameCursor + 1, fullGameFens.length - 1);
    handleFullGameJump(nextPly);
  }, [
    branchMode,
    fullGameCursor,
    fullGameFens.length,
    handleBranchNext,
    handleFullGameJump,
  ]);

  const handleRevealLastAction = useCallback(() => {
    if (branchMode) {
      handleBranchJump(branchMoves.length);
      return;
    }
    if (fullGameCursor === null || !fullGameFens.length) return;
    handleFullGameJump(fullGameFens.length - 1);
  }, [
    branchMode,
    branchMoves.length,
    fullGameCursor,
    fullGameFens.length,
    handleBranchJump,
    handleFullGameJump,
  ]);

  useEffect(() => {
    if (phase !== "reveal") return;
    const handler = (event: KeyboardEvent) => {
      const isNextKey =
        event.key === "ArrowRight" ||
        event.key === ">" ||
        (event.key === "." && event.shiftKey);
      const isPrevKey =
        event.key === "ArrowLeft" ||
        event.key === "<" ||
        (event.key === "," && event.shiftKey);
      const isStartKey = event.key === "ArrowUp";
      const isEndKey = event.key === "ArrowDown";

      if (isNextKey) {
        event.preventDefault();
        handleRevealNextAction();
      }
      if (isPrevKey) {
        event.preventDefault();
        handleRevealPrevAction();
      }
      if (isStartKey) {
        event.preventDefault();
        handleRevealFirstAction();
      }
      if (isEndKey) {
        event.preventDefault();
        handleRevealLastAction();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    phase,
    handleRevealNextAction,
    handleRevealPrevAction,
    handleRevealFirstAction,
    handleRevealLastAction,
  ]);

  useEffect(() => {
    if (phase !== "reveal") return;
    const boardShell = boardShellRef.current;
    if (!boardShell) return;

    const handler = (event: WheelEvent) => {
      if (isEditableWheelTarget(event.target)) return;
      const direction = resolveWheelDirection(event.deltaY);
      if (!direction) return;
      event.preventDefault();

      const now = Date.now();
      if (now - lastWheelStepAtRef.current < WHEEL_NAVIGATION_COOLDOWN_MS) return;

      if (direction > 0) {
        if (branchMode) {
          const nextCursor = Math.min(branchCursor + 1, branchMoves.length);
          if (nextCursor === branchCursor) return;
          lastWheelStepAtRef.current = now;
          handleBranchJump(nextCursor);
          return;
        }
        if (fullGameCursor === null || !fullGameFens.length) return;
        const nextPly = Math.min(fullGameCursor + 1, fullGameFens.length - 1);
        if (nextPly === fullGameCursor) return;
        lastWheelStepAtRef.current = now;
        handleFullGameJump(nextPly);
        return;
      }

      if (direction < 0) {
        if (branchMode) {
          const prevCursor = Math.max(branchCursor - 1, 0);
          if (prevCursor === branchCursor) return;
          lastWheelStepAtRef.current = now;
          if (prevCursor <= 0) {
            handleReturnToGameLine();
            return;
          }
          handleBranchJump(prevCursor);
          return;
        }
        if (fullGameCursor === null || !fullGameFens.length) return;
        const prevPly = Math.max(fullGameCursor - 1, 0);
        if (prevPly === fullGameCursor) return;
        lastWheelStepAtRef.current = now;
        handleFullGameJump(prevPly);
      }
    };

    boardShell.addEventListener("wheel", handler, { passive: false });
    return () => boardShell.removeEventListener("wheel", handler);
  }, [
    phase,
    branchMode,
    branchCursor,
    branchMoves.length,
    fullGameCursor,
    fullGameFens.length,
    handleBranchJump,
    handleFullGameJump,
    handleReturnToGameLine,
  ]);

  useEffect(() => {
    cancelRevealAnalysisWork();

    if (phase !== "reveal") return;
    if (revealAnalysisLens !== "stockfish") return;
    if (!analysisEnabled) {
      analysisScoreDisplayRef.current = null;
      setAnalysisFrame(null);
      return;
    }
    if (isGameOverFen(boardFen)) {
      analysisScoreDisplayRef.current = null;
      setAnalysisFrame(null);
      return;
    }

    const token = revealAnalysisTokenRef.current + 1;
    revealAnalysisTokenRef.current = token;
    const abortController = new AbortController();
    revealAnalysisAbortRef.current = abortController;

    const runRevealAnalysis = async () => {
      const commitAnalysisFrame = (incoming: AnalysisFrame) => {
        setAnalysisHasLoadedOnce(true);
        setAnalysisFrame((previous) => {
          const nextFrame = keepDeeperFrame(previous, incoming);
          const liveFen = boardFenRef.current;
          if (nextFrame.fen === liveFen) {
            const previousSnapshot = analysisScoreDisplayRef.current;
            analysisScoreDisplayRef.current = {
              fen: liveFen,
              previousFen: previousBoardFenRef.current,
              score:
                nextFrame.scoreCp !== null && nextFrame.scoreCp !== undefined
                  ? nextFrame.scoreCp
                  : previousSnapshot?.score ?? null,
              depth: nextFrame.depth ?? previousSnapshot?.depth ?? null,
              mateIn: nextFrame.mateIn,
              multiPv:
                nextFrame.multiPv.length > 0 ? nextFrame.multiPv : previousSnapshot?.multiPv ?? [],
            };
          }
          return nextFrame;
        });
      };

      const baseDepth = revealBaselineTargetDepth;
      const targetDepth = analysisTargetDepthForCurrentFen;
      const maxPasses = Math.max(6, targetDepth - baseDepth + 1);
      const maxWallMs = Math.max(
        5000,
        Math.min(15000, evalMoveTimeMs * (targetDepth - baseDepth + 2)),
      );
      const cacheKey = revealAnalysisCacheKey(boardFen, evalDepth, evalMoveTimeMs, evalMultiPv);
      let cached = revealAnalysisCacheRef.current.get(cacheKey);
      if (!cached) {
        const persisted = readPersistedAnalysis(boardFen, evalMoveTimeMs);
        if (persisted) {
          cached = {
            scoreCp: persisted.scoreCp,
            mateIn: persisted.mateIn,
            bestMoveUci: persisted.bestMoveUci,
            depthReached: persisted.depthReached,
            targetDepth: persisted.targetDepth,
            multiPv: persisted.multiPv.slice(0, evalMultiPv),
          };
          revealAnalysisCacheRef.current.set(cacheKey, cached);
        }
      }
      if (cached) {
        commitAnalysisFrame({
          fen: boardFen,
          scoreCp: cached.scoreCp ?? null,
          mateIn: cached.mateIn ?? null,
          bestMoveSan: bestMoveSanFromFen(boardFen, cached.bestMoveUci),
          bestMoveUci: cached.bestMoveUci,
          depth: cached.depthReached,
          multiPv: cached.multiPv.slice(0, evalMultiPv),
        });
        const persistedTargetDepth = Math.max(cached.depthReached, cached.targetDepth ?? 0);
        if (persistedTargetDepth > targetDepth) {
          setAnalysisTargetDepthByFen((prev) => {
            const nextTargetDepth = Math.min(REVEAL_ANALYSIS_MAX_DEPTH, persistedTargetDepth);
            if (prev[boardFen] === nextTargetDepth) return prev;
            return { ...prev, [boardFen]: nextTargetDepth };
          });
        }
      } else {
        setAnalysisFrame(null);
      }
      if (!cached && !abortController.signal.aborted && revealAnalysisTokenRef.current === token) {
        const quickResult = await analyze(boardFen, {
          depth: Math.min(REVEAL_ANALYSIS_QUICK_DEPTH, baseDepth),
          movetimeMs: Math.min(evalMoveTimeMs, REVEAL_ANALYSIS_QUICK_MOVETIME_MS),
          multiPv: 1,
          signal: abortController.signal,
          priority: "high",
          isolated: true,
          onInfo: (snapshot) => {
            if (
              abortController.signal.aborted ||
              revealAnalysisTokenRef.current !== token
            ) {
              return;
            }
            commitAnalysisFrame({
              fen: boardFen,
              scoreCp: snapshot.scoreCp,
              mateIn: snapshot.mateIn,
              bestMoveUci: snapshot.bestMoveUci,
              bestMoveSan: bestMoveSanFromFen(boardFen, snapshot.bestMoveUci),
              depth: snapshot.depth,
              multiPv: snapshot.multiPv.slice(0, 1),
            });
          },
        });
        if (abortController.signal.aborted || revealAnalysisTokenRef.current !== token) {
          return;
        }
        commitAnalysisFrame({
          fen: boardFen,
          scoreCp: quickResult.scoreCp ?? null,
          mateIn: quickResult.mateIn ?? null,
          bestMoveSan: bestMoveSanFromFen(boardFen, quickResult.bestMoveUci),
          bestMoveUci: quickResult.bestMoveUci,
          depth: quickResult.depthReached,
          multiPv: quickResult.multiPv.slice(0, 1),
        });
      }
      let nextDepth = Math.max(baseDepth, (cached?.depthReached ?? baseDepth - 1) + 1);
      if (cached && cached.depthReached >= targetDepth) {
        return;
      }
      let passCount = 0;
      const startedAt = Date.now();

      while (
        !abortController.signal.aborted &&
        revealAnalysisTokenRef.current === token &&
        nextDepth <= targetDepth &&
        passCount < maxPasses &&
        Date.now() - startedAt < maxWallMs
      ) {
        const result = await analyze(boardFen, {
          depth: nextDepth,
          movetimeMs: evalMoveTimeMs,
          multiPv: evalMultiPv,
          signal: abortController.signal,
          onInfo: (snapshot) => {
            if (
              abortController.signal.aborted ||
              revealAnalysisTokenRef.current !== token
            ) {
              return;
            }
            commitAnalysisFrame({
              fen: boardFen,
              scoreCp: snapshot.scoreCp,
              mateIn: snapshot.mateIn,
              bestMoveUci: snapshot.bestMoveUci,
              bestMoveSan: bestMoveSanFromFen(boardFen, snapshot.bestMoveUci),
              depth: snapshot.depth,
              multiPv: snapshot.multiPv.slice(0, evalMultiPv),
            });
          },
        });
        if (abortController.signal.aborted || revealAnalysisTokenRef.current !== token) {
          return;
        }
        commitAnalysisFrame({
          fen: boardFen,
          scoreCp: result.scoreCp ?? null,
          mateIn: result.mateIn ?? null,
          bestMoveSan: bestMoveSanFromFen(boardFen, result.bestMoveUci),
          bestMoveUci: result.bestMoveUci,
          depth: Math.max(nextDepth, result.depthReached),
          multiPv: result.multiPv.slice(0, evalMultiPv),
        });
        revealAnalysisCacheRef.current.set(cacheKey, {
          scoreCp: result.scoreCp,
          mateIn: result.mateIn ?? null,
          bestMoveUci: result.bestMoveUci,
          depthReached: Math.max(nextDepth, result.depthReached),
          targetDepth,
          multiPv: result.multiPv.slice(0, evalMultiPv),
        });
        writePersistedAnalysis({
          fen: boardFen,
          movetimeMs: evalMoveTimeMs,
          scoreCp: result.scoreCp,
          mateIn: result.mateIn ?? null,
          bestMoveUci: result.bestMoveUci,
          depthReached: Math.max(nextDepth, result.depthReached),
          targetDepth,
          multiPv: result.multiPv.slice(0, evalMultiPv),
        });

        passCount += 1;
        nextDepth += 1;
      }
    };

    const elapsedSinceBoardChange = Date.now() - revealLastBoardChangeAtRef.current;
    const debounceMs = Math.max(90, REVEAL_ANALYSIS_NAV_IDLE_MS - elapsedSinceBoardChange);
    revealAnalysisDebounceRef.current = window.setTimeout(() => {
      void runRevealAnalysis();
    }, debounceMs);

    return () => {
      cancelRevealAnalysisWork();
    };
  }, [
    analysisEnabled,
    analysisTargetDepthForCurrentFen,
    analyze,
    boardFen,
    cancelRevealAnalysisWork,
    evalDepth,
    evalMultiPv,
    phase,
    evalMoveTimeMs,
    revealAnalysisLens,
    revealBaselineTargetDepth,
    revealAnalysisCacheKey,
  ]);

  useEffect(() => {
    const token = maiaPredictionTokenRef.current + 1;
    maiaPredictionTokenRef.current = token;
    setMaiaPredictionError(null);

    if (phase !== "reveal" || revealAnalysisLens !== "maia" || !boardFen) {
      setMaiaPredictionMoves([]);
      setMaiaPredictionStatus("idle");
      return;
    }

    if (isGameOverFen(boardFen)) {
      setMaiaPredictionMoves([]);
      setMaiaPredictionStatus("ready");
      return;
    }

    if (plyCountFromFen(boardFen) <= 10) {
      setMaiaPredictionMoves([]);
      setMaiaPredictionStatus("opening_unavailable");
      return;
    }

    const cacheKey = `${maiaRating}:${boardFen}`;
    const cached = maiaPredictionCacheRef.current.get(cacheKey);
    if (cached) {
      setMaiaPredictionMoves(cached);
      setMaiaPredictionStatus("ready");
      return;
    }

    setMaiaPredictionStatus((previous) =>
      previous === "installing" ? previous : "checking",
    );

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const cachedModel = await isMaia2BrowserModelCached();
          if (maiaPredictionTokenRef.current !== token) return;
          if (!cachedModel) {
            setMaiaPredictionMoves([]);
            setMaiaPredictionStatus("install_required");
            return;
          }

          setMaiaPredictionStatus("loading");
          const prediction = await getMaia2BrowserEngine().predict({
            fen: boardFen,
            eloSelf: maiaRating,
            eloOppo: maiaRating,
          });
          if (maiaPredictionTokenRef.current !== token) return;
          const moves = prediction.moves.slice(0, 3).map((move) => ({
            uci: move.uci,
            san: maiaMoveSanFromFen(boardFen, move.uci),
            probability: move.probability,
          }));
          maiaPredictionCacheRef.current.set(cacheKey, moves);
          setMaiaPredictionMoves(moves);
          setMaiaPredictionStatus("ready");
        } catch (error) {
          if (maiaPredictionTokenRef.current !== token) return;
          setMaiaPredictionMoves([]);
          setMaiaPredictionError(
            error instanceof Error ? error.message : quickPlayText.maiaUnavailable,
          );
          setMaiaPredictionStatus("error");
        }
      })();
    }, MAIA_PREDICTION_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    boardFen,
    maiaRating,
    maiaRefreshNonce,
    phase,
    quickPlayText.maiaUnavailable,
    revealAnalysisLens,
  ]);

  const handleInstallMaiaForReveal = useCallback(async () => {
    const token = maiaPredictionTokenRef.current + 1;
    maiaPredictionTokenRef.current = token;
    setMaiaPredictionError(null);
    setMaiaInstallProgress(null);
    setMaiaPredictionStatus("installing");
    try {
      await installMaia2BrowserAssets((progress) => {
        if (maiaPredictionTokenRef.current !== token) return;
        setMaiaInstallProgress(progress);
      });
      if (maiaPredictionTokenRef.current !== token) return;
      setMaiaInstallProgress(null);
      setRevealAnalysisLens("maia");
      setMaiaRefreshNonce((previous) => previous + 1);
    } catch (error) {
      if (maiaPredictionTokenRef.current !== token) return;
      setMaiaPredictionError(
        error instanceof Error ? error.message : quickPlayText.maiaUnavailable,
      );
      setMaiaPredictionStatus("error");
    }
  }, [quickPlayText.maiaUnavailable]);

  const evaluateUserTrialMoveQuality = useCallback(
    async (
      baseFen: string,
      moves: FullGameMove[],
      masterMovesUci: string[] = [],
      options?: { signal?: AbortSignal },
    ): Promise<MoveQuality[]> => {
      return evaluateQuickPlayUserTrialMoveQuality({
        analyze,
        baseFen,
        moves,
        masterMovesUci,
        playerColor,
        reviewDepth,
        reviewMoveTimeMs,
        signal: options?.signal,
      });
    },
    [analyze, playerColor, reviewDepth, reviewMoveTimeMs],
  );

  useEffect(() => {
    if (phase !== "summary") return;
    if (!position) return;
    if (!userTrialMoves.length) return;
    const lineId = `user_trial:${position.id ?? index}`;
    const existing = userTrialQualityByLineId[lineId];
    const existingKey = userTrialQualityKeyByLineId[lineId];
    const existingMoveDetails = userTrialMoveDetailsByLineId[lineId];
    if (existingMoveDetails && existingMoveDetails.length > 0) {
      const derivedQuality = buildPhaseTwoQualityFromMoveDetails({
        baseFen: position.fen,
        moves: userTrialMoves,
        moveDetails: existingMoveDetails,
        playerColor,
      });
      const needsUpdate =
        !existing ||
        existing.length !== derivedQuality.length ||
        existing.some((value, idx) => value !== derivedQuality[idx]) ||
        existingKey !== userTrialQualityConfigKey;
      if (needsUpdate) {
        setUserTrialQualityByLineId((prev) => ({ ...prev, [lineId]: derivedQuality }));
        setUserTrialQualityKeyByLineId((prev) => ({
          ...prev,
          [lineId]: userTrialQualityConfigKey,
        }));
      }
      return;
    }
    if (
      existing &&
      existing.length === userTrialMoves.length &&
      existingKey === userTrialQualityConfigKey
    ) {
      return;
    }
    if (userTrialQualityInFlightRef.current.has(lineId)) return;
    let cancelled = false;
    const abortController = new AbortController();
    userTrialQualityInFlightRef.current.add(lineId);
    (async () => {
      try {
        const quality = await evaluateUserTrialMoveQuality(
          position.fen,
          userTrialMoves,
          masterLineUci,
          { signal: abortController.signal },
        );
        if (cancelled) return;
        setUserTrialQualityByLineId((prev) => ({ ...prev, [lineId]: quality }));
        setUserTrialQualityKeyByLineId((prev) => ({
          ...prev,
          [lineId]: userTrialQualityConfigKey,
        }));
      } finally {
        userTrialQualityInFlightRef.current.delete(lineId);
      }
    })();
    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [
    phase,
    position,
    index,
    userTrialMoves,
    userTrialQualityByLineId,
    userTrialQualityKeyByLineId,
    userTrialMoveDetailsByLineId,
    userTrialQualityConfigKey,
    evaluateUserTrialMoveQuality,
    masterLineUci,
    playerColor,
  ]);

  useEffect(() => {
    if (phase !== "summary") return;
    if (!position?.id) return;
    void fetchRevealContext(position.id);
  }, [phase, position?.id, fetchRevealContext]);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (analysisEnabled && !analysisHasLoadedOnce) return;
    let cancelled = false;
    const abortController = new AbortController();

    const run = async () => {
      const nextQualities: Record<string, MoveQuality[]> = {};
      const entries = Object.values(savedVariations);
      for (const group of entries) {
        for (const line of group.lines) {
          if (line.kind !== "user_trial") continue;
          const existing = userTrialQualityByLineId[line.id];
          const existingKey = userTrialQualityKeyByLineId[line.id];
          if (
            existing &&
            existing.length === line.moves.length &&
            existingKey === userTrialQualityConfigKey
          ) {
            continue;
          }
          const moveDetails = userTrialMoveDetailsByLineId[line.id];
          if (moveDetails && moveDetails.length > 0) {
            nextQualities[line.id] = buildPhaseTwoQualityFromMoveDetails({
              baseFen: group.baseFen,
              moves: line.moves,
              moveDetails,
              playerColor,
            });
            continue;
          }
          if (userTrialQualityInFlightRef.current.has(line.id)) continue;
          userTrialQualityInFlightRef.current.add(line.id);
          try {
            const quality = await evaluateUserTrialMoveQuality(
              group.baseFen,
              line.moves,
              masterLineUci,
              { signal: abortController.signal },
            );
            if (cancelled) return;
            nextQualities[line.id] = quality;
          } finally {
            userTrialQualityInFlightRef.current.delete(line.id);
          }
        }
      }
      if (cancelled) return;
      if (Object.keys(nextQualities).length > 0) {
        setUserTrialQualityByLineId((prev) => ({ ...prev, ...nextQualities }));
        setUserTrialQualityKeyByLineId((prev) => {
          const next = { ...prev };
          Object.keys(nextQualities).forEach((lineId) => {
            next[lineId] = userTrialQualityConfigKey;
          });
          return next;
        });
      }
    };

    void run();
    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [
    analysisEnabled,
    analysisHasLoadedOnce,
    phase,
    savedVariations,
    evaluateUserTrialMoveQuality,
    userTrialQualityByLineId,
    userTrialQualityKeyByLineId,
    userTrialMoveDetailsByLineId,
    userTrialQualityConfigKey,
    index,
    playerColor,
    masterLineUci,
  ]);

  const moveRowsForDisplay = useMemo(() => {
    const padded = Array.from({ length: requiredUserMoves }, (_, i) => ({
      moveNumber: i + 1,
      white: "?",
      black: "?",
    }));
    moveRows.forEach((row, idx) => {
      if (padded[idx]) {
        padded[idx] = {
          moveNumber: padded[idx].moveNumber,
          white: row.white ?? (row.black ? "..." : "?"),
          black: row.black ?? "?",
        };
      }
    });
    return padded;
  }, [moveRows, requiredUserMoves]);

  const fullGameRowsForDisplay = useMemo(() => {
    if (!fullGameMoves.length) return [];
    const rows: MoveRow[] = [];
    let moveNumber = 1;
    for (let i = 0; i < fullGameMoves.length; i += 2) {
      rows.push({
        moveNumber,
        white: fullGameMoves[i]?.san,
        black: fullGameMoves[i + 1]?.san,
      });
      moveNumber += 1;
    }
    return rows;
  }, [fullGameMoves]);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (didAutoScrollRevealRef.current) return;
    if (!fullGameRowsForDisplay.length) return;
    const container = revealNotationRef.current;
    const target = firstHighlightedMoveRef.current;
    if (!container || !target) return;
    // Ensure layout is ready before attempting to scroll.
    const frame = requestAnimationFrame(() => {
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const targetOffsetWithinContainer = targetRect.top - containerRect.top;
      const centeredScrollTop =
        container.scrollTop +
        targetOffsetWithinContainer -
        container.clientHeight / 2 +
        target.offsetHeight / 2;
      container.scrollTop = Math.max(0, centeredScrollTop);
      didAutoScrollRevealRef.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [phase, fullGameRowsForDisplay.length, highlightStartPly]);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (branchMode) return;
    if (fullGameCursor === null) return;
    const container = revealNotationRef.current;
    if (!container) return;
    const activeNode = container.querySelector<HTMLElement>(
      `[data-ply="${fullGameCursor}"]`,
    );
    if (!activeNode) return;
    ensureFullyVisibleInContainer(container, activeNode, 10);
  }, [phase, branchMode, fullGameCursor]);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (!branchMode) return;
    if (!branchLineId) return;
    const container = revealNotationRef.current;
    if (!container) return;

    const escapedLineId = CSS.escape(branchLineId);
    const stepSelector =
      branchCursor > 0
        ? `[data-variation-line-id="${escapedLineId}"][data-variation-step="${branchCursor}"]`
        : "";
    const exactStepNode = stepSelector
      ? container.querySelector<HTMLElement>(stepSelector)
      : null;
    const lineNode =
      exactStepNode ??
      container.querySelector<HTMLElement>(`[data-variation-line-id="${escapedLineId}"]`);

    if (!lineNode) return;
    const lineContainer =
      lineNode.closest<HTMLElement>(`[data-variation-container-id="${escapedLineId}"]`) ??
      container.querySelector<HTMLElement>(
        `[data-variation-container-id="${escapedLineId}"]`,
      ) ??
      lineNode;
    ensureFullyVisibleInContainer(container, lineContainer, 10);
  }, [phase, branchMode, branchLineId, branchCursor, savedVariations]);

  const activeSummarySnapshot =
    summarySnapshot && position && summarySnapshot.positionId === position.id
      ? summarySnapshot
      : null;
  const summaryComparisonModeLocked =
    activeSummarySnapshot?.comparisonMode ?? summaryComparisonMode;
  const summaryTerminalOutcomeLocked =
    activeSummarySnapshot?.terminalOutcome ?? summaryTerminalOutcome;
  const summaryEndedEarlyLocked =
    activeSummarySnapshot?.endedEarly ?? summaryEndedEarly;
  const summaryTierOverrideLocked = activeSummarySnapshot?.tier ?? summaryTierOverride;
  const summaryPuzzleAccuracy = activeSummarySnapshot?.puzzleAccuracy ?? currentPuzzleAccuracy;

  const summaryDeltaCp = useMemo(() => {
    if (activeSummarySnapshot) return activeSummarySnapshot.deltaCp;
    const start = normalizeEvalCp(startEval) ?? 0;
    const end = normalizeEvalCp(endEval) ?? start;
        return deltaEval ?? computeQuickPlayEvalDeltaCp(start, end, playerColor);
  }, [activeSummarySnapshot, startEval, endEval, deltaEval, playerColor]);

  const summaryGapVsMasterCp = useMemo(() => {
    if (activeSummarySnapshot) return activeSummarySnapshot.gapVsMasterCp;
    return computeGapVsMaster(summaryDeltaCp, masterDeltaEval ?? masterDeltaEvalRef.current ?? null);
  }, [activeSummarySnapshot, summaryDeltaCp, masterDeltaEval]);

  const userMovesUci = useMemo(() => {
    if (activeSummarySnapshot) return activeSummarySnapshot.userMovesUci;
    return userTrialMoves.map((move) => toUci(move));
  }, [activeSummarySnapshot, userTrialMoves]);
  const noUserMovesSummary = activeSummarySnapshot
    ? activeSummarySnapshot.userMoveCount <= 0
    : userMoveCount <= 0;
  const currentTrialLineId = useMemo(
    () => `user_trial:${position?.id ?? index}`,
    [position?.id, index],
  );
  const currentSummaryMoveDetails = useMemo(
    () => activeSummarySnapshot?.moveDetails ?? userTrialMoveDetailsByLineId[currentTrialLineId] ?? [],
    [activeSummarySnapshot, userTrialMoveDetailsByLineId, currentTrialLineId],
  );
  const directSummaryMasterReference = useMemo(
    () => computeMasterReferenceAccuracyDiagnostics(currentSummaryMoveDetails),
    [currentSummaryMoveDetails],
  );
  const directSummaryComparableMoveCount = directSummaryMasterReference.comparableMoveCount;

  const baseSummaryFeedback = useMemo<SummaryFeedback>(() => {
    const feedback = buildSummaryFeedback({
      masterName: trainingSideName,
      userDeltaCp: summaryDeltaCp,
      masterDeltaCp:
        activeSummarySnapshot?.masterDeltaCp ??
        masterDeltaEval ??
        masterDeltaEvalRef.current ??
        null,
      userMovesUci,
      masterMovesUci: masterLineUci,
      requiredPlies: userMovesUci.length,
      locale,
    });
    const comparableTier = enforceMasterComparableTier(feedback.tier, summaryComparisonModeLocked);
    if (comparableTier === feedback.tier) return feedback;
    return buildSummaryFeedbackFromTier(comparableTier, trainingSideName, locale);
  }, [
    activeSummarySnapshot?.masterDeltaCp,
    trainingSideName,
    summaryDeltaCp,
    masterDeltaEval,
    userMovesUci,
    masterLineUci,
    summaryComparisonModeLocked,
    locale,
  ]);

  const directSummaryMasterReferenceAccuracy = directSummaryMasterReference.accuracy;

  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();

    const setUnavailable = (reason: string) => {
      if (cancelled) return;
      setSummaryMasterReferenceEstimate(null);
      setSummaryMasterReferenceStatus("unavailable");
      setSummaryMasterReferenceUnavailableReason(reason);
    };

    if (phase !== "summary") {
      setSummaryMasterReferenceEstimate(null);
      setSummaryMasterReferenceStatus("unavailable");
      setSummaryMasterReferenceUnavailableReason(null);
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    if (activeSummarySnapshot) {
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    if (summaryCanonicalMasterPending) {
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    if (directSummaryMasterReferenceAccuracy !== null) {
      setSummaryMasterReferenceEstimate(null);
      setSummaryMasterReferenceStatus("ready");
      setSummaryMasterReferenceUnavailableReason(null);
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    if (!position) {
      setUnavailable("Reference data is unavailable for this puzzle.");
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    if (!position.master_line.length) {
      setUnavailable("Master line data is missing for this puzzle.");
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    if (userMovesUci.length < 1) {
      setUnavailable("Play at least one move to compare with the original game.");
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    const canonicalMoves: FullGameMove[] = [];
    for (const masterMove of position.master_line) {
      const uci = masterMove?.uci;
      if (!uci) {
        setUnavailable("Master line data is incomplete for this puzzle.");
        return () => {
          cancelled = true;
          abortController.abort();
        };
      }
      const parsed = uciToMove(uci);
      if (!parsed) {
        setUnavailable("Master line data is invalid for this puzzle.");
        return () => {
          cancelled = true;
          abortController.abort();
        };
      }
      canonicalMoves.push({
        san: masterMove.san,
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion ?? null,
      });
    }

    const replayPlies = Math.min(
      countCanonicalMasterReplayPlies({
        baseFen: position.fen,
        masterLineUci,
        playerColor,
        requiredUserMoves,
      }),
      canonicalMoves.length,
    );
    if (replayPlies < 1) {
      setUnavailable("Master line is shorter than this attempt, so reference accuracy is unavailable.");
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    const canonicalSlice = canonicalMoves.slice(0, replayPlies);
    const canonicalMasterSlice = masterLineUci.slice(0, replayPlies);
    if (
      canonicalMasterSlice.length !== replayPlies ||
      canonicalMasterSlice.some((uci) => !uci)
    ) {
      setUnavailable("Master line is incomplete, so reference accuracy is unavailable.");
      return () => {
        cancelled = true;
        abortController.abort();
      };
    }

    setSummaryMasterReferenceEstimate(null);
    setSummaryMasterReferenceStatus("calculating");
    setSummaryMasterReferenceUnavailableReason(null);

    void evaluateUserLineScoring(
      position.fen,
      canonicalSlice,
      canonicalMasterSlice,
      { signal: abortController.signal },
    )
      .then((result) => {
        if (cancelled || abortController.signal.aborted) return;
        const estimate = result.accuracy?.puzzleAccuracy ?? null;
        if (estimate === null || !Number.isFinite(estimate)) {
          setUnavailable("Master line is too short to compute stable reference accuracy.");
          return;
        }
        const canonicalDiagnostics = computeMasterReferenceAccuracyDiagnostics(result.moveDetails);
        logMasterAccuracyTrace({
          traceKey: `canonical:${position.id}:${index}:${replayPlies}`,
          context: "canonical-master-estimate",
          positionId: position.id,
          userAccuracyResult: result.accuracy,
          masterReferenceDiagnostics: canonicalDiagnostics,
          moveDetails: result.moveDetails,
          note: "Canonical fallback estimate from master-line replay.",
        });
        setSummaryMasterReferenceEstimate(estimate);
        setSummaryMasterReferenceStatus("ready");
        setSummaryMasterReferenceUnavailableReason(null);
      })
      .catch((error: unknown) => {
        if (cancelled || abortController.signal.aborted) return;
        if (isAnalysisCancelledError(error)) return;
        setUnavailable("Reference evaluation could not be completed for this line.");
      });

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [
    phase,
    activeSummarySnapshot,
    summaryCanonicalMasterPending,
    directSummaryMasterReferenceAccuracy,
    position,
    index,
    userMovesUci,
    masterLineUci,
    evaluateUserLineScoring,
    logMasterAccuracyTrace,
    playerColor,
    requiredUserMoves,
  ]);

  const summaryMasterReferenceDisplay = useMemo(
    () =>
      resolveSummaryMasterReferenceDisplay({
        activeSnapshot: activeSummarySnapshot
          ? {
              accuracy: activeSummarySnapshot.masterReferenceAccuracy,
              comparableMoveCount: activeSummarySnapshot.masterReferenceComparableMoveCount,
              status: activeSummarySnapshot.masterReferenceStatus,
            }
          : null,
        canonicalPending: summaryCanonicalMasterPending,
        directAccuracy: directSummaryMasterReferenceAccuracy,
        directComparableMoveCount: directSummaryComparableMoveCount,
        estimateAccuracy: summaryMasterReferenceEstimate,
        status: summaryMasterReferenceStatus,
      }),
    [
      activeSummarySnapshot,
      directSummaryComparableMoveCount,
      directSummaryMasterReferenceAccuracy,
      summaryCanonicalMasterPending,
      summaryMasterReferenceEstimate,
      summaryMasterReferenceStatus,
    ],
  );
  const summaryMasterReferenceAccuracy = summaryMasterReferenceDisplay.accuracy;
  const summaryMasterReferenceComparableMoveCount =
    summaryMasterReferenceDisplay.comparableMoveCount;
  const summaryMasterReferenceConfidence = useMemo<MasterReferenceConfidence | null>(() => {
    if (summaryMasterReferenceAccuracy === null) return null;
    if (activeSummarySnapshot) {
      if (summaryMasterReferenceComparableMoveCount >= 4) return "high";
      if (summaryMasterReferenceComparableMoveCount >= 2) return "medium";
      return "low";
    }
    if (directSummaryMasterReferenceAccuracy !== null) {
      if (directSummaryComparableMoveCount >= 4) return "high";
      if (directSummaryComparableMoveCount >= 2) return "medium";
      return "low";
    }
    const canonicalReplayPlies = position
      ? countCanonicalMasterReplayPlies({
          baseFen: position.fen,
          masterLineUci,
          playerColor,
          requiredUserMoves,
        })
      : 0;
    if (canonicalReplayPlies >= 5) return "medium";
    return "low";
  }, [
    summaryMasterReferenceAccuracy,
    activeSummarySnapshot,
    summaryMasterReferenceComparableMoveCount,
    directSummaryMasterReferenceAccuracy,
    directSummaryComparableMoveCount,
    position,
    masterLineUci,
    playerColor,
    requiredUserMoves,
  ]);
  const summaryMasterReferenceEffectiveStatus: MasterReferenceStatus =
    summaryMasterReferenceDisplay.effectiveStatus;
  const summaryMasterReferenceEffectiveUnavailableReason =
    summaryMasterReferenceEffectiveStatus === "unavailable"
      ? activeSummarySnapshot?.masterReferenceUnavailableReason ??
        summaryMasterReferenceUnavailableReason
      : null;
  const summaryMasterReferenceDisplayStatus: MasterReferenceDisplayStatus =
    summaryMasterReferenceDisplay.displayStatus;
  const summaryMasterReferenceDisplayUnavailableReason =
    summaryMasterReferenceDisplayStatus === "unavailable"
      ? summaryMasterReferenceEffectiveUnavailableReason
      : null;

  const summaryEffectiveTier = useMemo<SummaryTier>(() => {
    const adjustedFromAccuracy = applySecondaryAccuracyAdjustment(
      baseSummaryFeedback.tier,
      summaryGapVsMasterCp,
      summaryPuzzleAccuracy?.puzzleAccuracy ?? null,
    );
    const tierWithOverride = summaryTierOverrideLocked ?? adjustedFromAccuracy;
    const coreTier = enforceMasterComparableTier(
      resolveCoreSummaryTier({
        candidateTier: tierWithOverride,
        moveDetails: currentSummaryMoveDetails,
        gapVsMasterCp: summaryGapVsMasterCp,
      }),
      summaryComparisonModeLocked,
    );
    const tierWithMasterReferenceAdjustment = applyMasterReferenceAccuracyAdjustment({
      candidateTier: coreTier,
      userReferenceAccuracy: summaryPuzzleAccuracy?.puzzleAccuracy ?? null,
      masterReferenceAccuracy: summaryMasterReferenceAccuracy,
    });
    return applyCriticalOutcomeGuards({
      candidateTier: tierWithMasterReferenceAdjustment,
      moveDetails: currentSummaryMoveDetails,
      userCheckmated: summaryTerminalOutcomeLocked === "user_checkmated",
      opponentCheckmated: summaryTerminalOutcomeLocked === "opponent_checkmated",
    });
  }, [
    baseSummaryFeedback.tier,
    summaryGapVsMasterCp,
    summaryPuzzleAccuracy?.puzzleAccuracy,
    summaryTierOverrideLocked,
    currentSummaryMoveDetails,
    summaryComparisonModeLocked,
    summaryTerminalOutcomeLocked,
    summaryMasterReferenceAccuracy,
  ]);

  const sharedDecision = useMemo(
    () => compareSharedDecision(currentSummaryMoveDetails, userMoveCount),
    [currentSummaryMoveDetails, userMoveCount],
  );
  const forkMove = sharedDecision.ply === null ? null : currentSummaryMoveDetails[sharedDecision.ply - 1];
  const lineAccuracyTitle = {
    en: "Line accuracy", tr: "Devam doğruluğu", fr: "Précision des lignes", hi: "पूरी लाइन की सटीकता",
  }[locale];
  const summaryMasterComparisonVerdict: MasterComparisonVerdict = sharedDecision.verdict;

  const comparisonUserName = { en: "You", tr: "Sen", fr: "Vous", hi: "आप" }[locale];
  const referenceMove = forkMove?.masterMoveSan || forkMove?.masterMoveUci || gameReferenceDisplayName;
  const higherMove = sharedDecision.verdict === "better" ? forkMove?.san : referenceMove;
  const moveHeadline = sharedDecision.verdict === "similar"
    ? { en: "Both moves scored similarly", tr: "İki hamlenin puanı yakın",
        fr: "Les deux coups sont proches", hi: "दोनों चालों के अंक करीब हैं" }[locale]
    : { en: `${higherMove} scored higher`, tr: `${higherMove} daha yüksek puan aldı`,
        fr: `${higherMove} obtient le meilleur score`, hi: `${higherMove} को अधिक अंक मिले` }[locale];

  const summaryMasterComparisonCopy = useMemo(
    () =>
      buildMasterComparisonCopy({
        verdict: summaryMasterComparisonVerdict,
        userName: comparisonUserName,
        masterName: gameReferenceComparisonName,
        userAccuracy: sharedDecision.userAccuracy,
        masterAccuracy: sharedDecision.masterAccuracy,
        gapVsMasterCp: summaryGapVsMasterCp,
        masterReferenceStatus:
          summaryMasterReferenceDisplayStatus === "refining"
            ? "calculating"
            : summaryMasterReferenceDisplayStatus,
        masterReferenceConfidence: summaryMasterReferenceConfidence,
        unavailableReason: summaryMasterReferenceDisplayUnavailableReason,
        includeAccuracyLine: false,
        locale,
      }),
    [
      summaryMasterComparisonVerdict,
      comparisonUserName,
      gameReferenceComparisonName,
      sharedDecision.userAccuracy,
      sharedDecision.masterAccuracy,
      summaryGapVsMasterCp,
      summaryMasterReferenceDisplayStatus,
      summaryMasterReferenceConfidence,
      summaryMasterReferenceDisplayUnavailableReason,
      locale,
    ],
  );

  const summaryMasterReferenceStatusLine = useMemo(() => {
    return formatMasterReferenceStatusLine({
      status: summaryMasterReferenceDisplayStatus,
      unavailableReason: summaryMasterReferenceDisplayUnavailableReason,
      locale,
    });
  }, [
    summaryMasterReferenceDisplayStatus,
    summaryMasterReferenceDisplayUnavailableReason,
    locale,
  ]);

  const summaryMasterReferenceStatusClass = useMemo(
    () => resolveMasterReferenceStatusClass(summaryMasterReferenceDisplayStatus),
    [summaryMasterReferenceDisplayStatus],
  );

  useEffect(() => {
    if (phase !== "summary") return;
    if (!position) return;
    if (!summaryPuzzleAccuracy) return;

    const noteParts: string[] = [];
    noteParts.push(`master_status=${summaryMasterReferenceEffectiveStatus}`);
    if (summaryMasterReferenceConfidence) {
      noteParts.push(`master_confidence=${summaryMasterReferenceConfidence}`);
    }
    if (summaryMasterReferenceEffectiveUnavailableReason) {
      noteParts.push(`reason=${summaryMasterReferenceEffectiveUnavailableReason}`);
    }
    if (
      summaryMasterReferenceEffectiveStatus === "ready" &&
      directSummaryMasterReference.diagnostics === null &&
      summaryMasterReferenceAccuracy !== null
    ) {
      noteParts.push(`master_estimate=${summaryMasterReferenceAccuracy.toFixed(1)}`);
    }

    logMasterAccuracyTrace({
      traceKey: `summary:${position.id}:${index}:${summaryMasterReferenceEffectiveStatus}:${summaryMasterReferenceAccuracy ?? "na"}:${summaryEffectiveTier}`,
      context: "summary-panel",
      positionId: position.id,
      userAccuracyResult: summaryPuzzleAccuracy,
      masterReferenceDiagnostics: directSummaryMasterReference,
      moveDetails: currentSummaryMoveDetails,
      comparisonMode: summaryComparisonModeLocked,
      note: noteParts.join(" | "),
    });
  }, [
    phase,
    position,
    index,
    summaryPuzzleAccuracy,
    directSummaryMasterReference,
    currentSummaryMoveDetails,
    summaryComparisonModeLocked,
    summaryMasterReferenceEffectiveStatus,
    summaryMasterReferenceAccuracy,
    summaryMasterReferenceConfidence,
    summaryMasterReferenceEffectiveUnavailableReason,
    summaryEffectiveTier,
    logMasterAccuracyTrace,
  ]);

  const isSummaryContinueBlocked = useMemo(() => {
    if (summaryScoringPending || isLoadingEval) return true;
    if (summaryMasterReferenceEffectiveStatus === "calculating") return true;
    return false;
  }, [summaryMasterReferenceEffectiveStatus, summaryScoringPending, isLoadingEval]);

  const summaryFeedback = useMemo<SummaryFeedback>(() => {
    if (noUserMovesSummary) {
      const title =
        locale === "tr"
          ? "Çizgi oynanmadi"
          : locale === "fr"
            ? "Aucune ligne jouée"
            : locale === "hi"
              ? "??? ???? ???? ???? ??"
              : "No line played";
      const subtitle = summaryEndedEarlyLocked
        ? locale === "tr"
          ? "Hamle yapmadan bu bulmacayi erken bitirdin."
          : locale === "fr"
            ? "Vous avez terminé cette énigme plus tôt sans jouer de coup."
            : locale === "hi"
              ? "???? ???? ??? ??? ?? ????? ?? ????? ?????? ?????"
              : "You finished this puzzle early before making a move."
        : locale === "tr"
          ? "Hamle yapmadan bu bulmacayi bitirdin."
          : locale === "fr"
            ? "Vous avez terminé cette énigme sans jouer de coup."
            : locale === "hi"
              ? "???? ???? ??? ??? ?? ????? ?????? ???"
              : "You ended this puzzle before making a move.";
      const coachLine =
        locale === "tr"
          ? "Kararlarini oyunla karsilastirmak için en az bir hamle yap."
          : locale === "fr"
            ? "Jouez au moins un coup pour comparer vos décisions à la partie."
            : locale === "hi"
              ? "???? ?????? ?? ??? ?? ????? ???? ?? ??? ?? ?? ?? ?? ??? ?????"
              : "Play at least one move to compare your decisions with the game.";
      return {
        tier: "acceptable",
        title,
        subtitle,
        coachLine,
      };
    }
    if (summaryEffectiveTier === baseSummaryFeedback.tier) return baseSummaryFeedback;
    return buildSummaryFeedbackFromTier(summaryEffectiveTier, trainingSideName, locale);
  }, [
    summaryEffectiveTier,
    baseSummaryFeedback,
    trainingSideName,
    noUserMovesSummary,
    summaryEndedEarlyLocked,
    locale,
  ]);

  const summaryComparisonCardClass = useMemo(() => {
    if (
      summaryMasterReferenceDisplayStatus === "calculating" ||
      summaryMasterReferenceDisplayStatus === "refining"
    ) {
      return "border-cyan-300/35 bg-cyan-500/12";
    }
    if (summaryMasterComparisonVerdict === "better") {
      return "border-emerald-300/35 bg-emerald-500/15";
    }
    if (summaryMasterComparisonVerdict === "worse") {
      return "border-red-300/35 bg-red-500/15";
    }
    return "border-cyan-300/35 bg-cyan-500/12";
  }, [summaryMasterComparisonVerdict, summaryMasterReferenceDisplayStatus]);

  const summaryUserAccuracy = summaryPuzzleAccuracy?.puzzleAccuracy ?? null;
  const summaryShowAccuracyBoxes = summaryUserAccuracy !== null;
  const summaryUserAccuracyLabel = useMemo(
    () => formatSummaryAccuracyLabel(summaryUserAccuracy, locale),
    [summaryUserAccuracy, locale],
  );
  const summaryMasterAccuracyLabel = useMemo(
    () =>
      formatSummaryMasterAccuracyLabel({
        accuracy: summaryMasterReferenceAccuracy,
        status: summaryMasterReferenceDisplayStatus,
        locale,
      }),
    [summaryMasterReferenceAccuracy, summaryMasterReferenceDisplayStatus, locale],
  );

  const analysisDisplayFrame = useMemo(() => {
    if (!analysisFrame) return null;
    return analysisFrame.fen === boardFen ? analysisFrame : null;
  }, [analysisFrame, boardFen]);
  const analysisFallbackSnapshot = useMemo(() => {
    const fallback = analysisScoreDisplayRef.current;
    if (!fallback) return null;
    if (fallback.fen !== boardFen && fallback.fen !== previousBoardFenRef.current) return null;
    if (
      fallback.fen === previousBoardFenRef.current &&
      performance.now() > staleRevealScoreExpiresAtRef.current
    ) {
      return null;
    }
    return fallback;
  }, [boardFen]);

  const analysisDisplayScore = useMemo(() => {
    if (analysisDisplayFrame?.scoreCp !== null && analysisDisplayFrame?.scoreCp !== undefined) {
      return analysisDisplayFrame.scoreCp;
    }
    return analysisFallbackSnapshot?.score ?? null;
  }, [analysisDisplayFrame, analysisFallbackSnapshot]);

  const analysisDisplayMateIn = analysisDisplayFrame
    ? analysisDisplayFrame.mateIn
    : analysisFallbackSnapshot?.mateIn ?? null;
  const deferredAnalysisLineFen = useDeferredValue(
    analysisDisplayFrame?.fen ?? analysisFallbackSnapshot?.fen ?? boardFen,
  );
  const deferredAnalysisLineEntries = useDeferredValue(
    analysisDisplayFrame?.multiPv.length
      ? analysisDisplayFrame.multiPv
      : analysisFallbackSnapshot?.multiPv ?? [],
  );
  const deferredAnalysisLineTerminal = useDeferredValue(
    phase === "reveal" && isGameOverFen(boardFen),
  );
  const analysisDisplayLines = useMemo(
    () =>
      sortStockfishMultiPvLines(deferredAnalysisLineEntries)
        .slice(0, evalMultiPv)
        .map((line) => ({
        multipv: line.multipv,
        evalText: formatStockfishEval({
          scoreCp: line.scoreCp,
          mateIn: line.mateIn,
          terminal: deferredAnalysisLineTerminal,
        }),
        pvText: buildStockfishPvPreview(deferredAnalysisLineFen, line.pvUci),
      })),
    [deferredAnalysisLineEntries, deferredAnalysisLineFen, deferredAnalysisLineTerminal, evalMultiPv],
  );
  const analysisDisplayDepth = useMemo(() => {
    if (analysisDisplayFrame?.depth !== null && analysisDisplayFrame?.depth !== undefined) {
      return analysisDisplayFrame.depth;
    }
    return analysisFallbackSnapshot?.depth ?? null;
  }, [analysisDisplayFrame, analysisFallbackSnapshot]);

  const checkmateEvalBarWhitePercent = useMemo(
    () => resolveCheckmateEvalBarWhitePercent(boardFen),
    [boardFen],
  );

  const analysisBarValue = useMemo(() => {
    if (checkmateEvalBarWhitePercent !== null) {
      evalBarLastPercentRef.current = checkmateEvalBarWhitePercent;
      return checkmateEvalBarWhitePercent;
    }
    if (phase === "reveal" && isGameOverFen(boardFen)) {
      evalBarLastPercentRef.current = 50;
      return 50;
    }
    if (analysisDisplayScore === null) {
      return evalBarLastPercentRef.current;
    }
    const next = mapAnalysisScoreToEvalBarWhitePercent(analysisDisplayScore);
    evalBarLastPercentRef.current = next;
    return next;
  }, [analysisDisplayScore, boardFen, checkmateEvalBarWhitePercent, phase]);

  const analysisPositionTerminal = useMemo(
    () => phase === "reveal" && isGameOverFen(boardFen),
    [boardFen, phase],
  );
  const analysisDepthLabel = analysisDisplayDepth === null ? null : `d${analysisDisplayDepth}`;

  const analysisIsLoading = useMemo(
    () =>
      phase === "reveal" &&
      analysisEnabled &&
      !analysisPositionTerminal &&
      analysisDisplayDepth === null &&
      !analysisHasLoadedOnce,
    [analysisDisplayDepth, analysisEnabled, analysisHasLoadedOnce, analysisPositionTerminal, phase],
  );
  const analysisShowLineText =
    analysisDisplayFrame !== null || (!analysisIsLoading && analysisDisplayLines.length > 0);
  const analysisDepthForGoDeeper = useMemo(() => {
    if (analysisDisplayFrame?.depth !== null && analysisDisplayFrame?.depth !== undefined) {
      return analysisDisplayFrame.depth;
    }
    const fallback = analysisScoreDisplayRef.current;
    if (!fallback || fallback.fen !== boardFen) return null;
    return fallback.depth ?? null;
  }, [analysisDisplayFrame, boardFen]);
  const canGoDeeperNow =
    analysisDepthForGoDeeper !== null &&
    analysisDepthForGoDeeper >= 18 &&
    analysisDepthForGoDeeper < REVEAL_ANALYSIS_MAX_DEPTH &&
    analysisTargetDepthForCurrentFen < REVEAL_ANALYSIS_MAX_DEPTH;
  const analysisEvalText = useMemo(
    () =>
      formatStockfishEval({
        scoreCp: analysisDisplayScore,
        mateIn: analysisDisplayMateIn,
        terminal: analysisPositionTerminal,
      }),
    [analysisDisplayMateIn, analysisDisplayScore, analysisPositionTerminal],
  );

  const getVariationAtAnchor = useCallback(
    (anchor: BranchAnchor): ResolvedVariationLine[] => {
      const key = anchorKey(anchor);
      const group = savedVariations[key];
      const fromSaved = (group?.lines ?? []).map((line) => ({
        anchor,
        id: line.id,
        moves: line.moves,
        cursor: line.moves.length,
        kind: line.kind ?? "analysis",
        label: line.label,
        moveQuality: line.moveQuality,
      }));

      if (branchAnchor && anchorKey(branchAnchor) === key && branchLineId) {
        const idx = fromSaved.findIndex((line) => line.id === branchLineId);
        const activeLine = {
          anchor,
          id: branchLineId,
          moves: branchMoves,
          cursor: branchCursor,
          kind: fromSaved[idx]?.kind ?? "analysis",
          label: fromSaved[idx]?.label,
          moveQuality: fromSaved[idx]?.moveQuality,
        };
        if (idx === -1) {
          return [...fromSaved, activeLine];
        }
        const next = [...fromSaved];
        next[idx] = activeLine;
        return next;
      }
      return fromSaved;
    },
    [branchAnchor, branchLineId, branchMoves, branchCursor, savedVariations],
  );

  const getUserTrialMoveQualityClass = useCallback(
    (
      lineId: string,
      idx: number,
      fallback?: MoveQuality[],
    ): string => {
      const quality = userTrialQualityByLineId[lineId]?.[idx] ?? fallback?.[idx] ?? "neutral";
      if (quality === "red") return "text-red-300";
      if (quality === "orange") return "text-orange-300";
      if (quality === "yellow") return "text-yellow-300";
      return "";
    },
    [userTrialQualityByLineId],
  );

  const variationsByAnchorPly = useMemo<Record<number, ResolvedVariationLine[]>>(() => {
    const anchors = new Set<number>();
    Object.keys(savedVariations).forEach((key) => {
      const match = key.match(/^fullgame:(\d+)$/);
      if (match?.[1]) anchors.add(Number(match[1]));
    });
    if (branchAnchor) anchors.add(branchAnchor.ply);

    const next: Record<number, ResolvedVariationLine[]> = {};
    [...anchors]
      .sort((a, b) => a - b)
      .forEach((ply) => {
        const anchor: BranchAnchor = { section: "fullgame", ply };
        const lines = getVariationAtAnchor(anchor);
        if (lines.length > 0) next[ply] = lines;
      });
    return next;
  }, [branchAnchor, getVariationAtAnchor, savedVariations]);

  const doneSummary = useMemo(
    () => setSummary ?? buildQuickPlaySetSummary(puzzleRecords, positions.length),
    [setSummary, puzzleRecords, positions.length],
  );

  const trendLabel = useMemo(() => {
    if (doneSummary.trendDelta >= 4) return quickPlayText.trendImproving;
    if (doneSummary.trendDelta <= -4) return quickPlayText.trendDropping;
    return quickPlayText.trendStable;
  }, [doneSummary.trendDelta, quickPlayText]);

  const tierLabelMap: Record<SummaryTier, string> = {
    exact_match: quickPlayText.tierExactMatch,
    better_than_game: quickPlayText.tierBetterThanGame,
    acceptable: quickPlayText.tierSolid,
    slightly_worse: quickPlayText.tierSlightlyWorse,
    significantly_worse: quickPlayText.tierOffPlan,
  };
  const isLessonSession = Boolean(sessionSource?.lessonId);
  const isQuickPlaySession = !sessionSource || sessionSource.mode === "quick_play";
  const isCustomPgnSession = sessionSource?.mode === "custom_pgn";
  const isRatingSparringSession = Boolean(sessionSource?.ratingSparring);
  const reviewQueueMode = resolveReviewQueueMode(sessionSource?.setId);
  const isReviewCleanupSession = Boolean(reviewQueueMode);
  const lessonStarsEarned =
    lessonCompletionStars?.earned ?? computeLessonStarsFromAccuracy(doneSummary.setAccuracy);
  const lessonBestStars = lessonCompletionStars?.best ?? lessonStarsEarned;
  const ratingSparringSetPoints = useMemo(() => {
    if (!isRatingSparringSession) return null;
    return puzzleRecords.filter((record) =>
      isRatingSparringOutplayedRecord({
        decision: record.decision,
        userAccuracy: record.puzzleAccuracy,
        originalAccuracy: record.masterReferenceAccuracy ?? null,
        tier: record.tier,
      }),
    ).length;
  }, [isRatingSparringSession, puzzleRecords]);

  useEffect(() => {
    if (!isQuickPlaySession) return;
    const tick = () => setDailySetCountdown(formatDailySetCountdown(Date.now()));
    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [isQuickPlaySession]);

  if (!positions.length) {
    return (
      <div className="max-w-2xl mx-auto text-white">
        <h1 className="text-2xl mb-2">{quickPlayText.quickPlay}</h1>
        <p className="text-white/60">{quickPlayText.noPositions}</p>
      </div>
    );
  }

  if (phase === "done") {
    if (!doneSummary.completedPuzzles || (isLessonSession && doneSummary.completedPuzzles < positions.length)) {
      return (
        <section className="mx-auto max-w-md rounded-xl bg-white/5 p-6 text-white">
          <h2 className="text-xl font-bold">Incomplete practice</h2>
          <p className="my-3">{doneSummary.completedPuzzles} of {positions.length} positions scored. Skipped positions don’t count toward accuracy or earn lesson stars.</p>
          <button type="button" className="mr-5 underline" onClick={handleRestart}>Try again</button>
          <button type="button" className="underline" onClick={handleBackToDashboard}>Back to training</button>
        </section>
      );
    }
    if (
      isLessonSession ||
      isQuickPlaySession ||
      isReviewCleanupSession ||
      isGuestTrialSession ||
      isCustomPgnSession
    ) {
      const quickPlayStars = computeLessonStarsFromAccuracy(doneSummary.setAccuracy);
      const earnedStars = isLessonSession ? lessonStarsEarned : quickPlayStars;
      const bestStars = isLessonSession ? lessonBestStars : quickPlayStars;
      return (
        <LessonCompleteCelebration
          lessonTitle={
            isLessonSession
              ? sessionSource?.lessonTitle ?? sessionSource?.setTitle ?? quickPlayText.trainingPathLesson
              : isGuestTrialSession
                ? sessionSource?.setTitle ?? "5-position trial"
              : isRatingSparringSession
                ? sessionSource?.setTitle ?? "Rating Sparring"
              : isReviewCleanupSession
                ? sessionSource?.setTitle ??
                  (reviewQueueMode === "fixed"
                    ? quickPlayText.fixedRetentionModeLabel
                    : quickPlayText.activeRepairModeLabel)
                : sessionSource?.setTitle ?? quickPlayText.quickPlaySession
          }
          accuracy={doneSummary.setAccuracy}
          earnedStars={earnedStars}
          bestStars={bestStars}
          sessionKind={
            isGuestTrialSession
                ? "guest_trial"
              : isRatingSparringSession
                ? "rating_sparring"
              : isCustomPgnSession
                ? "custom_pgn"
              : isLessonSession
                ? "lesson"
                : isReviewCleanupSession
                  ? "review"
                  : "quick_play"
          }
          modeLabel={
            isGuestTrialSession
              ? "Try yourline"
              : isRatingSparringSession
                ? "Rating Sparring"
              : isCustomPgnSession
                ? "Your Games"
              : isLessonSession
              ? undefined
              : isReviewCleanupSession
                ? reviewQueueMode === "fixed"
                  ? quickPlayText.fixedRetentionModeLabel
                  : quickPlayText.activeRepairModeLabel
                : quickPlayText.quickPlay
          }
          footerNote={
            isReviewCleanupSession && queueCleanupSummary
              ? queueCleanupSummary.queueMode === "fixed"
                ? `${quickPlayText.cleanupResult}: ${quickPlayText.reviewOutcomeRetainedFixed} ${queueCleanupSummary.positive}, ${quickPlayText.reviewOutcomeReopenedActive} ${queueCleanupSummary.negative}.`
                : `${quickPlayText.cleanupResult}: ${quickPlayText.reviewOutcomeFixed} ${queueCleanupSummary.positive}, ${quickPlayText.reviewOutcomeKeptActive} ${queueCleanupSummary.negative}.`
              : undefined
          }
          onContinue={
            isGuestTrialSession
              ? handleSignUpFromTrial
              : isCustomPgnSession
                ? handleBackToYourGames
              : isReviewCleanupSession
                ? handleRestart
                : handleBackToDashboard
          }
          onReplay={
            isGuestTrialSession
              ? handleBackToLanding
              : isRatingSparringSession
                ? undefined
              : isCustomPgnSession
                ? handleRestart
              : isReviewCleanupSession
                ? handleBackToStats
                : handleRestart
          }
          sparringPointsEarned={ratingSparringSetScore?.earned ?? null}
          sparringCurrentScore={ratingSparringSetScore?.currentScore ?? null}
          sparringGoal={ratingSparringSetScore?.goal ?? null}
        />
      );
    }

    const doneTierRows = (Object.keys(tierLabelMap) as SummaryTier[]).map((tier) => {
      const count = doneSummary.tierCounts[tier] ?? 0;
      const ratio = doneSummary.completedPuzzles
        ? (count / doneSummary.completedPuzzles) * 100
        : 0;
      return {
        key: tier,
        label: tierLabelMap[tier],
        count,
        ratio,
      };
    });

    return (
      <QuickPlayDonePanel
        setCompleteText={quickPlayText.setComplete}
        completedPuzzles={doneSummary.completedPuzzles}
        totalPuzzles={doneSummary.totalPuzzles}
        puzzlesCompletedText={quickPlayText.puzzlesCompleted}
        setAccuracyText={quickPlayText.setAccuracy}
        setAccuracyValue={`${doneSummary.setAccuracy.toFixed(1)}%`}
        trendText={quickPlayText.trend}
        trendLabel={trendLabel}
        trendDeltaValue={`${doneSummary.trendDelta >= 0 ? "+" : ""}${doneSummary.trendDelta.toFixed(1)}`}
        verdictDistributionText={quickPlayText.verdictDistribution}
        tierRows={doneTierRows}
        topCriticalMomentsText={quickPlayText.topCriticalMoments}
        criticalMoments={doneSummary.topCriticalMoments}
        puzzleText={quickPlayText.puzzle}
        noMajorDropsText={quickPlayText.noMajorDrops}
        nextFocus={doneSummary.nextFocus}
        focusRecommendationTargetCount={focusRecommendation?.targetCount ?? null}
        continuePlanText={quickPlayText.continuePlan}
        runFixPackText={quickPlayText.runFixPack}
        reviewWeakPositionsText={quickPlayText.reviewWeakPositions}
        needMoreDataText={quickPlayText.needMoreData}
        onContinuePlan={handleContinuePlan}
        onRunFixPack={handleRunFixPack}
        onRunSpacedReview={handleRunSpacedReview}
        restartSessionText={quickPlayText.restartSession}
        backToDashboardText={quickPlayText.backToDashboard}
        onRestart={handleRestart}
        onBackToDashboard={handleBackToDashboard}
      />
    );
  }

  const playPhasePanel = (
    <QuickPlayPlayPanel
      playPromptSegments={playPromptSegments}
      showPreparingReview={summaryScoringPending || (isLoadingEval && userMoveCount > 0)}
      preparingReviewText={quickPlayText.preparingReview}
      enginePendingMove={enginePendingMove}
      stockfishThinkingText={quickPlayText.stockfishThinking}
      movesText={quickPlayText.moves}
      moveRows={moveRowsForDisplay}
      allowEarlyStop={quickPlaySettings.allowEarlyStop}
      onEndLineEarly={handleEndLineEarly}
      endLineEarlyDisabled={enginePendingMove || isBusyRef.current || userMoveCount > 0}
      finishNowText={quickPlayText.finishNow}
      onReset={handleReset}
      resetDisabled={resetsRemaining <= 0}
      resetPositionText={quickPlayText.resetPosition}
      resetsRemaining={resetsRemaining}
    />
  );

  const summaryPhasePanel = (
    <QuickPlaySummaryPanel
      summaryEndedEarly={summaryEndedEarlyLocked}
      noUserMovesSummary={noUserMovesSummary}
      partialAttemptText={locale === "en" ? "Practice only · This early review won’t count toward progress." : quickPlayText.partialAttempt}
      summaryTitle={summaryFeedback.title}
      summarySubtitle={summaryFeedback.subtitle}
      comparisonCardClass={summaryComparisonCardClass}
      didYouPlayBetterText={sharedDecision.ply === null ? quickPlayText.didYouPlayBetter : {
        en: "First different move", tr: "İlk farklı hamle", fr: "Premier coup différent", hi: "पहली अलग चाल",
      }[locale]}
      comparisonHeadline={forkMove ? moveHeadline : summaryMasterComparisonCopy.headline}
      showAccuracyBoxes={summaryShowAccuracyBoxes}
      yourPerspectiveLabel={comparisonUserName}
      userAccuracyLabel={summaryUserAccuracyLabel}
      masterDisplayName={gameReferenceDisplayName}
      masterAccuracyLabel={summaryMasterAccuracyLabel}
      comparisonDetail={forkMove ? "" : summaryMasterComparisonCopy.detail}
      comparisonMetrics={forkMove ? (
        <div className="space-y-2 text-sm tabular-nums">
          {[
            [comparisonUserName, forkMove.san, formatSummaryAccuracyLabel(sharedDecision.userAccuracy, locale)],
            [gameReferenceDisplayName, referenceMove, formatSummaryAccuracyLabel(sharedDecision.masterAccuracy, locale)],
          ].map(([name, move, score], index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto_4.5rem] items-center gap-2 rounded-lg bg-black/20 px-3 py-2">
              <span className="truncate text-white/80" title={name ?? undefined}>{name}</span>
              <strong className="text-white">{move}</strong>
              <strong className="text-right text-white">{score}</strong>
            </div>
          ))}
          {summaryShowAccuracyBoxes && (
            <div className="mt-3 border-t border-white/15 pt-2 text-xs text-white/75">
              <p className="mb-1 font-semibold">{lineAccuracyTitle}</p>
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <span>{comparisonUserName} {summaryUserAccuracyLabel}</span>
                <span>{gameReferenceDisplayName} {summaryMasterAccuracyLabel}</span>
              </div>
            </div>
          )}
        </div>
      ) : undefined}
      masterReferenceStatusClass={summaryMasterReferenceStatusClass}
      masterReferenceStatusLine={summaryMasterReferenceDisplayStatus === "ready" ? "" : summaryMasterReferenceStatusLine}
      exploreMasterText={quickPlayText.exploreMasterInPosition.replace(
        "{master}",
        gameReferenceDisplayName,
      )}
      onContinue={handleContinue}
      continueDisabled={isSummaryContinueBlocked}
      continueText={quickPlayText.continue}
      calculatingText={quickPlayText.calculating}
    />
  );

  const maiaRevealPanel = (
    <AnalysisBoardMaiaPanel
      labels={quickPlayText}
      rating={maiaRating}
      ratingOptions={MAIA2_RATING_OPTIONS}
      onRatingChange={setMaiaRating}
      moves={maiaPredictionMoves.slice(0, 3)}
      status={maiaPredictionStatus}
      installProgressLabel={formatMaiaInstallProgress(maiaInstallProgress)}
      errorMessage={maiaPredictionError}
      installAvailable={areMaia2BrowserAssetsAvailable()}
      onInstall={() => void handleInstallMaiaForReveal()}
      onRefresh={() => setMaiaRefreshNonce((previous) => previous + 1)}
    />
  );

  const revealPhasePanel = (
    <QuickPlayRevealPanel
      exploreMasterText={quickPlayText.exploreMasterInPosition.replace(
        "{master}",
        gameReferenceDisplayName,
      )}
      analysisLens={revealAnalysisLens}
      onToggleAnalysisLens={() =>
        setRevealAnalysisLens((current) =>
          current === "stockfish" ? "maia" : "stockfish",
        )
      }
      analysisLensToggleText={revealAnalysisLens === "stockfish" ? "M" : "S"}
      analysisLensToggleTitle={
        revealAnalysisLens === "stockfish"
          ? quickPlayText.showMaiaLens
          : quickPlayText.showStockfishLens
      }
      analysisEnabled={analysisEnabled}
      onToggleAnalysis={() => setAnalysisEnabled((prev) => !prev)}
      analysisToggleTitle={
        analysisEnabled ? quickPlayText.hideAnalysis : quickPlayText.showAnalysis
      }
      analysisIsLoading={analysisIsLoading}
      stockfishLoadingText={quickPlayText.stockfishLoading}
      analysisEvalText={analysisEvalText}
      analysisDepthLabel={analysisDepthLabel}
      canGoDeeperNow={canGoDeeperNow}
      onGoDeeper={() =>
        setAnalysisTargetDepthByFen((prev) => {
          const nextTargetDepth = Math.min(
            REVEAL_ANALYSIS_MAX_DEPTH,
            analysisTargetDepthForCurrentFen + REVEAL_ANALYSIS_DEEPEN_STEP,
          );
          if (prev[boardFen] === nextTargetDepth) return prev;
          return { ...prev, [boardFen]: nextTargetDepth };
        })
      }
      goDeeperTitle={quickPlayText.goDeeperTitle}
      goDeeperAria={quickPlayText.goDeeperAria}
      analysisDisplayLines={analysisDisplayLines}
      analysisLineCount={evalMultiPv}
      analysisShowLineText={analysisShowLineText}
      branchMode={branchMode}
      onReturnToGameLine={handleReturnToGameLine}
      returnToOriginalGameText={quickPlayText.returnToOriginalGame}
      fullGameError={fullGameError}
      revealContextLoading={revealContextLoading}
      hasFullGameRows={fullGameRowsForDisplay.length > 0}
      loadingShortText={quickPlayText.loadingShort}
      fullGameUnavailableText={quickPlayText.fullGameUnavailable}
      maiaPanel={maiaRevealPanel}
    >
      <QuickPlayRevealNotation
        revealNotationRef={revealNotationRef}
        firstHighlightedMoveRef={firstHighlightedMoveRef}
        mainlineMoves={fullGameMoves}
        variationsByAnchorPly={variationsByAnchorPly}
        annotationsByPly={revealNotes}
        branchMode={branchMode}
        branchAnchor={branchAnchor}
        branchLineId={branchLineId}
        branchCursor={branchCursor}
        fullGameCursor={fullGameCursor}
        hasAnswerSegment={hasAnswerSegment}
        highlightStartPly={highlightStartPly}
        highlightEndPly={highlightEndPly}
        yourLineText={quickPlayText.yourLine}
        stepText={quickPlayText.step}
        targetLineEndsHereText={quickPlayText.targetLineEndsHere}
        onDeleteBranchLine={handleDeleteBranchLine}
        onOpenVariationMove={handleOpenVariationMove}
        getUserTrialMoveQualityClass={getUserTrialMoveQualityClass}
        onFullGameJump={handleFullGameJump}
      />
      <QuickPlayRevealControls
        onFirst={handleRevealFirstAction}
        canFirst={canRevealFirst}
        firstText={quickPlayText.first}
        onPrev={handleRevealPrevAction}
        canPrev={canRevealPrev}
        prevText={quickPlayText.prev}
        onNext={handleRevealNextAction}
        canNext={canRevealNext}
        nextText={quickPlayText.next}
        onLast={handleRevealLastAction}
        canLast={canRevealLast}
        lastText={quickPlayText.last}
        onNextPosition={handleNextPosition}
        nextPuzzleText={quickPlayText.nextPuzzle}
      />
    </QuickPlayRevealPanel>
  );

  return (
    <DecisionTrainingSessionView
      beforeWorkspace={
        scoringFailed ? (
          <div role="alert" className="rounded-xl border border-amber-300/30 p-4 text-amber-100">
            Analysis was incomplete. This position hasn’t been scored.
            <button type="button" className="ml-3 underline" onClick={() => {
              reviewLineScoringCacheRef.current.clear();
              reviewFenAnalysisCacheRef.current.clear();
              void finalizeLineToSummary(chessRef.current);
            }}>Retry analysis</button>
            <button type="button" className="ml-3 underline" onClick={() => void initializePosition()}>
              Replay position
            </button>
          </div>
        ) : replyDialog
      }
      header={{
        puzzleLabel,
        showDailyReset: isQuickPlaySession,
        dailyResetInText: quickPlayText.dailyResetIn,
        dailySetCountdown,
        totalPositions: positions.length,
        currentIndex: index,
        sparringPointsLabel: isRatingSparringSession ? "Sparring" : null,
        sparringPointsValue: ratingSparringSetPoints,
      }}
      boardStage={{
        boardShellRef,
        boardRef,
        revealBranchMode: phase === "reveal" && branchMode,
        ephemeralNotice,
        boardShellStyle: resizableBoardShellStyle,
        revealMode: phase === "reveal",
        analysisEnabled,
        analysisBarValue,
        checkmateEvalBarWhitePercent,
        targetLineShineActive,
        showResizeHandle: showBoardResizeHandle,
        isResizing: isBoardResizing,
        onResizeHandlePointerDown: handleBoardResizePointerDown,
      }}
      boardToolbar={{
        boardLegendEntries,
        revealMode: phase === "reveal",
        saveMenuRef,
        saveMenuPanelRef,
        saveSnapshotPending,
        onSaveRevealToAnalysis: () => void handleSaveRevealToAnalysis(saveScope),
        saveScope,
        onToggleSaveMenu: () => setSaveMenuOpen((prev) => !prev),
        saveMenuOpen,
        saveMenuPosition,
        onSelectSaveScope: (nextSaveScope) => {
          setSaveScope(nextSaveScope);
          setSaveMenuOpen(false);
        },
        savingText: quickPlayText.saving,
        savePositionShortText: quickPlayText.savePositionShort,
        saveFullGameShortText: quickPlayText.saveFullGameShort,
        saveStartPositionText: quickPlayText.saveStartPosition,
        saveFullGameText: quickPlayText.saveFullGame,
        openSaveOptionsText: quickPlayText.openSaveOptions,
        saveOptionStartPositionText: quickPlayText.saveOptionStartPosition,
        saveOptionFullGameText: quickPlayText.saveOptionFullGame,
        onFlipBoard: handleToggleBoardFlip,
        boardFlipped: quickPlaySettings.boardFlipped,
        normalBoardText: quickPlayText.normalBoard,
        flipBoardText: quickPlayText.flipBoard,
      }}
      phase={phase}
      playContent={playPhasePanel}
      summaryContent={summaryPhasePanel}
      revealContent={revealPhasePanel}
      sidePanelRef={sidePanelRef}
      mobileRevealControls={
        phase === "reveal"
          ? {
              onFirst: handleRevealFirstAction,
              canFirst: canRevealFirst,
              firstText: quickPlayText.first,
              onPrev: handleRevealPrevAction,
              canPrev: canRevealPrev,
              prevText: quickPlayText.prev,
              onNext: handleRevealNextAction,
              canNext: canRevealNext,
              nextText: quickPlayText.next,
              onLast: handleRevealLastAction,
              canLast: canRevealLast,
              lastText: quickPlayText.last,
              onNextPosition: handleNextPosition,
              nextPuzzleText: quickPlayText.nextPuzzle,
            }
          : null
      }
      afterWorkspace={
        <>
          <QuickPlayTargetLineShineStyle />
          <PromotionPicker
            open={Boolean(promotionRequest)}
            color={getTurnColor()}
            onSelect={handlePromotionSelect}
            onCancel={handlePromotionCancel}
          />
        </>
      }
    />
  );
}
