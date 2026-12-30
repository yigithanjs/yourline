"use client";
import { useTrainingOwner } from "./training-account";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import {
  Chessground,
  type ChessgroundApi,
  type ChessgroundConfig,
  type ChessgroundKey,
  type ChessgroundPiece,
} from "@/components/chessboard/chessground-runtime";
import { LessonCompleteCelebration } from "@/components/quick-play/lesson-complete-celebration";
import { DecisionTrainingSessionView } from "@/components/quick-play/decision-training-session-view";
import { QuickPlayPlayPanel } from "@/components/quick-play/quick-play-play-panel";
import { QuickPlayRevealControls } from "@/components/quick-play/quick-play-reveal-controls";
import { QuickPlayRevealNotation } from "@/components/quick-play/quick-play-reveal-notation";
import { QuickPlayRevealPanel } from "@/components/quick-play/quick-play-reveal-panel";
import { QuickPlaySummaryPanel } from "@/components/quick-play/quick-play-summary-panel";
import {
  CrazyhousePocketRail,
  CrazyhousePocketRow,
} from "@/components/train/crazyhouse-pocket-rail";
import { useBoardResize } from "@/lib/board-resize";
import { useChessgroundLayoutSync } from "@/lib/chessground-layout-sync";
import { recordDailyQuestSession } from "@/lib/daily-quest-history-storage";
import type { QuickPlayLegendEntry, QuickPlayPromptSegment } from "@/lib/quick-play-copy";
import { appendTrainingSession, type TrainingSessionEntry } from "@/lib/training-session-storage";
import { replayVariantLine } from "@/lib/variants/ffish-runtime";
import {
  areVariantUciMovesEqual,
  normalizeVariantUci,
  variantMoveLastMoveSquares,
} from "@/lib/variants/variant-move";
import {
  compareVariantLineAccuracies,
  scoreVariantLine,
  scoreVariantMove,
  type VariantMoveScore,
} from "@/lib/variants/variant-rating-sparring-score";
import {
  buildVariantMoveRows,
  type VariantPresentationMove,
  type VariantRatingSparringPresentationHooks,
} from "@/lib/variants/variant-rating-sparring-presentation";
import type {
  VariantAnalysisResult,
  VariantLegalDropDestinations,
  VariantLegalMove,
  VariantPocketRole,
  VariantPocketState,
  VariantReplayMove,
  VariantRulesSession,
  VariantSide,
} from "@/lib/variants/variant-runtime-types";
import {
  createVariantSessionRuntime,
  type VariantSessionRuntime,
} from "@/lib/variants/variant-session-runtime";
import type { VariantRatingSparringConfig } from "@/lib/variants/variant-rating-sparring-config";
import {
  recordVariantRatingSparringProgress,
  type VariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";
import type {
  VariantRatingSparringMetadata,
  VariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-set";
import { runVariantPlayTurn } from "@/lib/variants/variant-rating-sparring-play-flow";
import {
  buildVariantAnalysisBranch,
  buildVariantExactGameMoveAnnotations,
} from "@/lib/variants/variant-rating-sparring-reveal-flow";
import {
  chooseVariantBoardMove,
  chooseVariantDropMove,
  oppositeVariantSide,
  resolveVariantEditableBranchLineId,
  resolveVariantHistoricalContinuation,
  toVariantBoardDests,
  variantAnchorKey,
  type VariantLineReplayResult,
  type VariantSessionPhase,
  type VariantSessionStatus,
  type VariantVariationGroup,
  type VariantVariationLine,
} from "@/lib/variants/variant-rating-sparring-session-core";
import {
  closeUnlockedAudioContext,
  getUnlockedAudioContext,
  startAudioUnlockTracking,
  warmAudioContextOnFirstGesture,
} from "@/lib/audio-unlock";
import { playChessMoveSound } from "@/lib/chess-move-sound";
import {
  QUICK_PLAY_ORIGINAL_FORK_BRUSH,
  QUICK_PLAY_USER_LINE_FORK_BRUSH,
  STOCKFISH_BEST_MOVE_DRAWABLE,
} from "@/lib/chessground-best-move-arrow";
import {
  variantBestMoveShape,
  variantReplayMoveShape,
} from "@/lib/variants/variant-chessground-shapes";
import {
  defaultQuickPlaySettings,
  readQuickPlaySettings,
} from "@/lib/quick-play-settings";
import {
  isEditableWheelTarget,
  resolveWheelDirection,
  WHEEL_NAVIGATION_COOLDOWN_MS,
} from "@/lib/quick-play-wheel-navigation";
import { resolveRatingSparringGoal } from "@/lib/rating-sparring-progress";
import { computeLessonStarsFromAccuracy } from "@/lib/training-path-progress";
import { mateToWhitePerspective, scoreToWhitePerspective } from "@/lib/eval-orientation";
import {
  compareVariantTrendLines,
  isVariantTrendDecisionContradictory,
  scoreVariantTrendLine,
  shouldVerifyVariantTrendDecision,
  type VariantTrendDecision,
  type VariantTrendLineScore,
} from "@/lib/variants/variant-trend-scoring";

const REQUIRED_USER_MOVES = 4;
const VARIANT_ANALYSIS_DEPTH = 6;
const VARIANT_ANALYSIS_MAX_DEPTH = 20;
const VARIANT_ANALYSIS_DEEPEN_STEP = 1;
const RESET_LIMIT = 3;
const EMPTY_DROPS: VariantLegalDropDestinations = {
  pawn: [],
  knight: [],
  bishop: [],
  rook: [],
  queen: [],
};
const EMPTY_POCKETS: VariantPocketState = {
  black: { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 },
  white: { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 },
};

function wait(milliseconds: number): Promise<void> {
  if (milliseconds <= 0) return Promise.resolve();
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

type VariantLineMove = VariantPresentationMove;

type VariantLineReview = {
  earnedProgressPoint: boolean;
  originalAccuracy: number | null;
  originalMoves: VariantLineMove[];
  originalTrend: VariantTrendLineScore | null;
  outplayedOriginal: boolean;
  userAccuracy: number | null;
  userMoves: VariantLineMove[];
  userTrend: VariantTrendLineScore | null;
};

type VariantSessionStatusAlias = VariantSessionStatus;
type VariantSessionPhaseAlias = VariantSessionPhase;
type VariantLineReplayResultAlias = VariantLineReplayResult<VariantReplayMove>;
type VariantEphemeralNotice = {
  expiresAt: number;
  id: number;
  text: string;
  tone: "info" | "success";
} | null;
type VariantVariationLineAlias = VariantVariationLine<VariantReplayMove>;
type VariantVariationGroupAlias = VariantVariationGroup<VariantReplayMove>;

type VariantSessionMetadata = VariantRatingSparringMetadata & {
  sampledBucket: number;
};

function parseFenMoveNumber(fen: string): number {
  const moveNumber = Number.parseInt(fen.split(/\s+/)[5] ?? "1", 10);
  return Number.isFinite(moveNumber) ? moveNumber : 1;
}

function didSideWinResult(result: string | undefined, side: VariantSide): boolean {
  return result === (side === "white" ? "1-0" : "0-1");
}

function formatAccuracy(value: number | null): string | null {
  return value === null ? null : `${value.toFixed(1)}%`;
}

function formatTrendCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function buildTrendHighlights(trend: VariantTrendLineScore): string[] {
  const highlights: string[] = [];
  const smallerDropCount = Math.max(0, trend.unfavorableTransitions - trend.collapseCount);

  if (trend.missedOpportunityCount > 0) {
    highlights.push(
      formatTrendCount(
        trend.missedOpportunityCount,
        "missed forced win",
      ),
    );
  }
  highlights.push(
    trend.collapseCount > 0
      ? formatTrendCount(trend.collapseCount, "major drop")
      : "No major drops",
  );
  if (smallerDropCount > 0) {
    highlights.push(
      formatTrendCount(
        smallerDropCount,
        "move lost some ground",
        "moves lost some ground",
      ),
    );
  }
  if (trend.favorableTransitions > 0) {
    highlights.push(
      formatTrendCount(
        trend.favorableTransitions,
        "move improved the position",
        "moves improved the position",
      ),
    );
  }
  if (trend.maintainedTransitions > 0) {
    highlights.push(
      formatTrendCount(
        trend.maintainedTransitions,
        "move held steady",
        "moves held steady",
      ),
    );
  }
  if (trend.exactBestMoveCount > 0) {
    highlights.push(formatTrendCount(trend.exactBestMoveCount, "move matched the engine", "moves matched the engine"));
  }

  return highlights.slice(0, 2);
}

function TrendScoreMeter({
  active,
  label,
  maximum,
  score,
  segments,
  tone,
}: {
  active: boolean;
  label: string;
  maximum: number;
  score: number;
  segments: number;
  tone: "cyan" | "gold";
}) {
  const filledSegments = Math.round((score / maximum) * segments);
  const filledClass = tone === "cyan" ? "bg-club-300" : "bg-amber-300";
  return (
    <div className={`transition duration-500 ${active ? "translate-y-0 opacity-100" : "translate-y-1 opacity-25"}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-white/48">
          {label}
        </span>
        <span className="text-xs font-black tabular-nums text-white">
          {active ? score : "--"} <span className="text-[9px] text-white/40">/ {maximum}</span>
        </span>
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))` }}>
        {Array.from({ length: segments }, (_, index) => (
          <span
            key={index}
            className={`h-1.5 rounded-full transition-all duration-500 ${
              active && index < filledSegments ? `${filledClass} shadow-[0_0_8px_currentColor]` : "bg-white/10"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function TrendPerformanceCard({
  label,
  revealStage,
  trend,
}: {
  label: string;
  revealStage: number;
  trend: VariantTrendLineScore;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/12 bg-white/[0.045] p-3">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/52">
          {label}
        </div>
        <div className={`text-3xl font-black leading-none tabular-nums text-white transition duration-500 ${
          revealStage >= 3 ? "scale-100 opacity-100" : "scale-90 opacity-20"
        }`}>
          {revealStage >= 3 ? trend.score : "--"}
        </div>
      </div>
      <div className="mt-3 space-y-3">
        <TrendScoreMeter
          active={revealStage >= 1}
          label="Position handling"
          maximum={80}
          score={trend.handlingScore}
          segments={8}
          tone="cyan"
        />
        <TrendScoreMeter
          active={revealStage >= 2}
          label="Quality bonus"
          maximum={20}
          score={trend.qualityBonus}
          segments={4}
          tone="gold"
        />
      </div>
    </div>
  );
}

function formatEval(result: VariantAnalysisResult | null, fen: string): string {
  if (!result) return "--";
  const mateIn = mateToWhitePerspective(result.mateIn, fen);
  const scoreCp = scoreToWhitePerspective(result.scoreCp, fen);
  if (mateIn === 0) return "M0";
  if (mateIn !== null) return `${mateIn > 0 ? "+" : "-"}M${Math.abs(mateIn)}`;
  if (scoreCp === null) return "--";
  const pawns = scoreCp / 100;
  return `${pawns >= 0 ? "+" : ""}${pawns.toFixed(1)}`;
}

function scoreMoveIfAvailable(
  before: VariantAnalysisResult,
  after: VariantAnalysisResult,
  playedMoveUci?: string,
): VariantMoveScore | null {
  if (before.scoreCp === null || after.scoreCp === null) return null;
  return scoreVariantMove({
    bestMoveUci: before.bestMoveUci,
    childScoreCp: after.scoreCp,
    playedMoveUci,
    startingScoreCp: before.scoreCp,
  });
}

function trendDecisionIfAvailable(
  before: VariantAnalysisResult,
  after: VariantAnalysisResult,
  playedMoveUci?: string,
): VariantTrendDecision | null {
  if (
    before.scoreCp === null &&
    before.mateIn === null &&
    after.scoreCp === null &&
    after.mateIn === null
  ) {
    return null;
  }
  return {
    before: { mateIn: before.mateIn, scoreCp: before.scoreCp },
    after: {
      mateIn: after.mateIn === null ? null : -after.mateIn,
      scoreCp: after.scoreCp === null ? null : -after.scoreCp,
    },
    matchedBestMove: areVariantUciMovesEqual(playedMoveUci, before.bestMoveUci),
  };
}

function findVariantLineDivergenceOffset(
  gameMoves: VariantReplayMove[],
  startPly: number,
  lineMoves: VariantReplayMove[],
  includeExtension = false,
) {
  const comparableMoves = Math.min(lineMoves.length, Math.max(gameMoves.length - startPly, 0));
  for (let offset = 0; offset < comparableMoves; offset += 1) {
    if (lineMoves[offset]?.uci !== gameMoves[startPly + offset]?.uci) return offset;
  }
  return includeExtension && lineMoves.length > comparableMoves ? comparableMoves : -1;
}

export function VariantRatingSparringSession({
  config,
  initialProgress,
  onCloudProgress,
  onExit,
  presentation,
  set,
}: {
  config: VariantRatingSparringConfig;
  initialProgress: VariantRatingSparringProgress;
  onCloudProgress?: (params: {
    attemptsDelta: number;
    bucket: number;
    outplayedDelta: number;
  }) => void;
  onExit: () => void;
  presentation: VariantRatingSparringPresentationHooks;
  set: VariantRatingSparringSet<VariantSessionMetadata>;
}) {
  const owner = useTrainingOwner();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const boardShellRef = useRef<HTMLDivElement | null>(null);
  const sidePanelRef = useRef<HTMLElement | null>(null);
  const revealNotationRef = useRef<HTMLDivElement | null>(null);
  const firstHighlightedMoveRef = useRef<HTMLElement | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const saveMenuRef = useRef<HTMLDivElement | null>(null);
  const saveMenuPanelRef = useRef<HTMLDivElement | null>(null);
  const cgRef = useRef<ChessgroundApi | null>(null);
  const revealRulesRef = useRef<VariantRulesSession | null>(null);
  const revealRulesTokenRef = useRef(0);
  const analysisResultFenRef = useRef("");
  const analysisResultDepthRef = useRef(0);
  const analysisBestMoveSanFenRef = useRef("");
  const analysisBestMoveRequestRef = useRef(0);
  const selectedPocketRoleRef = useRef<VariantPocketRole | null>(null);
  const userMoveScoresRef = useRef<VariantMoveScore[]>([]);
  const userTrendDecisionsRef = useRef<VariantTrendDecision[]>([]);
  const lineMovesRef = useRef<VariantLineMove[]>([]);
  const playLastMoveRef = useRef<ChessgroundKey[] | undefined>(undefined);
  const boardOrientationRef = useRef<VariantSide>(set.metadata.trainSide);
  const initialMomentFenRef = useRef(set.moments[0]?.fen ?? "");
  const phaseRef = useRef<VariantSessionPhaseAlias>("play");
  const runtimeRef = useRef<VariantSessionRuntime | null>(null);
  runtimeRef.current ??= createVariantSessionRuntime(config.variant);
  const runtime = runtimeRef.current;
  const statusRef = useRef<VariantSessionStatusAlias>("loading");
  const lastWheelStepAtRef = useRef(0);
  const handleMoveRef = useRef<(from: ChessgroundKey, to: ChessgroundKey, promotion?: string) => void>(
    () => undefined,
  );
  const handleRevealMoveRef = useRef<
    (from: ChessgroundKey, to: ChessgroundKey, promotion?: string) => void
  >(() => undefined);
  const handleRevealLegalMoveRef = useRef<(move: VariantLegalMove) => void>(() => undefined);
  const playUserMoveRef = useRef<(move: VariantLegalMove) => void>(() => undefined);
  const noticeSeqRef = useRef(0);

  const [analysisEnabled, setAnalysisEnabled] = useState(true);
  const [showBestMoveArrow, setShowBestMoveArrow] = useState(
    defaultQuickPlaySettings.showBestMoveArrow,
  );
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<VariantAnalysisResult | null>(null);
  const [analysisBestMoveSan, setAnalysisBestMoveSan] = useState<string | null>(null);
  const [analysisTargetDepthByFen, setAnalysisTargetDepthByFen] = useState<Record<string, number>>(
    {},
  );
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [legalDrops, setLegalDrops] = useState<VariantLegalDropDestinations>(EMPTY_DROPS);
  const [pockets, setPockets] = useState<VariantPocketState>(EMPTY_POCKETS);
  const [selectedPocketRole, setSelectedPocketRole] = useState<VariantPocketRole | null>(null);
  selectedPocketRoleRef.current = selectedPocketRole;
  const [complete, setComplete] = useState(false);
  const [lineMoves, setLineMoves] = useState<VariantLineMove[]>([]);
  const [lineEndedByUser, setLineEndedByUser] = useState(false);
  const [lineTerminal, setLineTerminal] = useState(false);
  const [message, setMessage] = useState("");
  const [ephemeralNotice, setEphemeralNotice] = useState<VariantEphemeralNotice>(null);
  const [momentIndex, setMomentIndex] = useState(0);
  const [phase, setPhase] = useState<VariantSessionPhaseAlias>("play");
  const [progress, setProgress] = useState(initialProgress);
  const [resetsRemaining, setResetsRemaining] = useState(RESET_LIMIT);
  const [review, setReview] = useState<VariantLineReview | null>(null);
  const [revealPositionTerminal, setRevealPositionTerminal] = useState<boolean | null>(null);
  const [showSummaryScoreGuide, setShowSummaryScoreGuide] = useState(false);
  const [trendRevealStage, setTrendRevealStage] = useState(0);
  const [userRevealLine, setUserRevealLine] = useState<VariantLineReplayResultAlias | null>(null);
  // savedVariations: keyed by "fullgame:N", same structure as Standard.
  const [savedVariations, setSavedVariations] = useState<Record<string, VariantVariationGroupAlias>>({});
  // Live branch state mirrors Standard: moves being played in the current branch.
  const [branchMoves, setBranchMoves] = useState<VariantReplayMove[]>([]);
  const [branchBaseFen, setBranchBaseFen] = useState<string | null>(null);
  const [fullGameCursor, setFullGameCursor] = useState<number | null>(null);
  const [branchMode, setBranchMode] = useState(false);
  const [branchAnchorPly, setBranchAnchorPly] = useState<number | null>(null);
  const [branchLineId, setBranchLineId] = useState<string | null>(null);
  const [branchCursor, setBranchCursor] = useState(0);
  const [revealFen, setRevealFen] = useState(set.moments[0]?.fen ?? "");
  const [revealLegalMoves, setRevealLegalMoves] = useState<VariantLegalMove[]>([]);
  const [reviews, setReviews] = useState<VariantLineReview[]>([]);
  const [status, setStatus] = useState<VariantSessionStatusAlias>("loading");
  const [userMoveCount, setUserMoveCount] = useState(0);
  // Ref mirrors for use inside event handlers (avoid stale closures).
  const branchMovesRef = useRef<VariantReplayMove[]>([]);
  const branchBaseFenRef = useRef<string | null>(null);
  const branchLineIdRef = useRef<string | null>(null);
  const branchCursorRef = useRef(0);
  const branchAnchorPlyRef = useRef<number | null>(null);
  const branchModeRef = useRef(false);

  const moment = set.moments[momentIndex];
  const trainSide = set.metadata.trainSide;
  const opponentSide = oppositeVariantSide(trainSide);
  const boardOrientation = boardFlipped ? opponentSide : trainSide;
  boardOrientationRef.current = boardOrientation;
  phaseRef.current = phase;
  statusRef.current = status;
  const outplayedCount = reviews.filter((entry) => entry.earnedProgressPoint).length;
  const boardLegendEntries = useMemo<[QuickPlayLegendEntry, QuickPlayLegendEntry]>(
    () =>
      phase === "reveal"
        ? [
            { color: "white", label: set.metadata.white },
            { color: "black", label: set.metadata.black },
          ]
        : [
            { color: opponentSide, label: "Fairy Stockfish" },
            { color: trainSide, label: "You" },
          ],
    [opponentSide, phase, set.metadata.black, set.metadata.white, trainSide],
  );
  const {
    boardShellStyle,
    showResizeHandle,
    isResizing,
    onResizeHandlePointerDown,
  } = useBoardResize({ enabled: true, boardElementRef: boardShellRef });
  useChessgroundLayoutSync({ boardRef, cgRef });
  const userRevealLineId = `${config.variant}-user-line-${momentIndex}`;

  // getVariationAtAnchor: mirrors Standard's exact logic.
  // Returns saved lines for the anchor, with the live branch overlaid.
  const getVariationAtAnchor = useCallback(
    (anchorPly: number): Array<{
      anchor: { section: "fullgame"; ply: number };
      id: string;
      moves: VariantReplayMove[];
      cursor: number;
      kind: "user_trial" | "analysis";
      label?: string;
    }> => {
      const key = variantAnchorKey(anchorPly);
      const group = savedVariations[key];
      const fromSaved = (group?.lines ?? []).map((line) => ({
        anchor: { section: "fullgame" as const, ply: anchorPly },
        id: line.id,
        moves: line.moves,
        cursor: line.moves.length,
        kind: line.kind,
        label: line.label,
      }));
      if (branchAnchorPly === anchorPly && branchLineId) {
        const idx = fromSaved.findIndex((line) => line.id === branchLineId);
        const activeLine = {
          anchor: { section: "fullgame" as const, ply: anchorPly },
          id: branchLineId,
          moves: branchMoves,
          cursor: branchCursor,
          kind: fromSaved[idx]?.kind ?? ("analysis" as const),
          label: fromSaved[idx]?.label,
        };
        if (idx === -1) return [...fromSaved, activeLine];
        const next = [...fromSaved];
        next[idx] = activeLine;
        return next;
      }
      return fromSaved;
    },
    [branchAnchorPly, branchLineId, branchMoves, branchCursor, savedVariations],
  );

  const activeBranch = useMemo(() => {
    if (!branchMode || branchAnchorPly === null || !branchLineId) return null;
    if (branchLineId === userRevealLineId && userRevealLine && moment) {
      // branchAnchorPly is the divergence ply; branchCursor is notation-local.
      const divergenceOffset = branchAnchorPly - moment.ply;
      const divergingMoves = userRevealLine.moves.slice(divergenceOffset);
      const divergingFens = userRevealLine.fens.slice(divergenceOffset);
      return {
        anchorPly: branchAnchorPly,
        id: userRevealLineId,
        kind: "user_trial" as const,
        label: "Your line",
        replay: {
          finalFen: userRevealLine.finalFen,
          fens: divergingFens,
          moves: divergingMoves,
        },
      };
    }
    // For analysis branches: live branchMoves is authoritative for cursor/moves;
    // replay.fens is reconstructed lazily from savedVariations when needed.
    const key = variantAnchorKey(branchAnchorPly);
    const group = savedVariations[key];
    const savedLine = group?.lines.find((l) => l.id === branchLineId);
    if (!savedLine && !branchMoves.length) return null;
    const moves = branchMoves.length ? branchMoves : (savedLine?.moves ?? []);
    const baseFen = branchBaseFen ?? group?.baseFen ?? null;
    return {
      anchorPly: branchAnchorPly,
      id: branchLineId,
      kind: "analysis" as const,
      label: savedLine?.label ?? "Analysis",
      // replay.moves drives length/navigation; fens are only needed for FEN lookup.
      replay: {
        finalFen: "",
        fens: [],
        moves,
        baseFen: baseFen ?? "",
      },
    };
  }, [
    branchAnchorPly,
    branchBaseFen,
    branchLineId,
    branchMode,
    branchMoves,
    moment,
    savedVariations,
    userRevealLine,
    userRevealLineId,
  ]);

  const playMoveSound = useCallback((san: string) => {
    try {
      const context = getUnlockedAudioContext(audioRef);
      if (!context) return;
      playChessMoveSound(context, presentation.resolveMoveSound(san));
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.debug(`[${config.variant}-rating-sparring] move sound failed`, error);
      }
    }
  }, [config.variant, presentation]);

  const setBoardState = useCallback(
    ({ includeFen = false }: { includeFen?: boolean } = {}) => {
      const rules = runtime.rules();
      const cg = cgRef.current;
      if (!rules || !cg) return;
      const movable =
        statusRef.current === "playing" &&
        phaseRef.current === "play" &&
        rules.sideToMove() === trainSide;
      const boardConfig: ChessgroundConfig = {
        drawable: STOCKFISH_BEST_MOVE_DRAWABLE,
        orientation: boardOrientationRef.current,
        turnColor: rules.sideToMove(),
        movable: {
          color: movable ? trainSide : undefined,
          dests: movable ? toVariantBoardDests(rules.legalMoves()) : new Map(),
          free: false,
          showDests: movable,
          events: {
            after: (from, to, metadata) =>
              handleMoveRef.current(
                from,
                to,
                (metadata as { promotion?: string } | undefined)?.promotion,
              ),
            afterNewPiece: (role, key) => {
              const rules = phaseRef.current === "reveal" ? revealRulesRef.current : runtime.rules();
              const move = rules
                ? chooseVariantDropMove(rules.legalMoves(), role as VariantPocketRole, key)
                : null;
              if (!move) {
                setBoardState({ includeFen: true });
                return;
              }
              if (phaseRef.current === "reveal") handleRevealLegalMoveRef.current(move);
              else playUserMoveRef.current(move);
            },
          },
        },
        draggable: {
          enabled: movable,
          distance: 3,
          autoDistance: true,
          showGhost: true,
        },
        selectable: { enabled: movable },
        events: {
          select: (key) => {
            const role = selectedPocketRoleRef.current;
            if (!role) return;
            const move = chooseVariantDropMove(rules.legalMoves(), role, key);
            if (!move) {
              setSelectedPocketRole(null);
              setBoardState({ includeFen: true });
              return;
            }
            if (phaseRef.current === "reveal") handleRevealLegalMoveRef.current(move);
            else playUserMoveRef.current(move);
          },
        },
        lastMove: playLastMoveRef.current,
        highlight: {
          custom: new Map(
            (selectedPocketRoleRef.current
              ? rules.legalDrops()[selectedPocketRoleRef.current]
              : []
            ).map((key) => [key as ChessgroundKey, "move-dest"]),
          ),
        },
      };
      if (includeFen) boardConfig.fen = rules.fen();
      cg.set(boardConfig);
      setPockets(rules.pockets());
      setLegalDrops(movable && config.capabilities.drops ? rules.legalDrops() : EMPTY_DROPS);
      if (!movable) setSelectedPocketRole(null);
    },
    [config.capabilities.drops, runtime, trainSide],
  );

  const analyzeSafely = useCallback(async (
    fen: string,
    signal?: AbortSignal,
    depth =
      config.scoring.mode === "trend"
        ? config.scoring.policy.scoringDepth
        : VARIANT_ANALYSIS_DEPTH,
  ): Promise<VariantAnalysisResult> => {
    return runtime.analyzeSafely(fen, {
        depth,
        ...(depth === VARIANT_ANALYSIS_DEPTH ? { movetimeMs: 900 } : {}),
        priority: "normal",
        signal,
      });
  }, [config.scoring, runtime]);

  const analyzeRevealSafely = useCallback(async (
    fen: string,
    signal: AbortSignal,
    depth: number,
    onProgress: (result: VariantAnalysisResult) => void,
  ): Promise<VariantAnalysisResult> => {
    return runtime.analyzeSafely(fen, {
      depth,
      onProgress,
      priority: "normal",
      signal,
    });
  }, [runtime]);

  const resolveTrendDecision = useCallback(async ({
    after,
    afterFen,
    before,
    beforeFen,
    playedMoveUci,
  }: {
    after: VariantAnalysisResult;
    afterFen: string;
    before: VariantAnalysisResult;
    beforeFen: string;
    playedMoveUci: string;
  }): Promise<VariantTrendDecision | null> => {
    const initial = trendDecisionIfAvailable(before, after, playedMoveUci);
    if (
      !initial ||
      config.scoring.mode !== "trend" ||
      !shouldVerifyVariantTrendDecision(initial, config.scoring.policy)
    ) {
      return initial;
    }
    const [verifiedBefore, verifiedAfter] = await Promise.all([
      analyzeSafely(beforeFen, undefined, config.scoring.policy.verificationDepth),
      analyzeSafely(afterFen, undefined, config.scoring.policy.verificationDepth),
    ]);
    const verified = trendDecisionIfAvailable(verifiedBefore, verifiedAfter, playedMoveUci);
    if (
      !verified &&
      (initial.before.mateIn !== null || initial.after.mateIn !== null)
    ) {
      return null;
    }
    return verified
      ? {
          ...verified,
          matchedBestMove:
            (initial.matchedBestMove || verified.matchedBestMove) &&
            !isVariantTrendDecisionContradictory(verified, config.scoring.policy),
        }
      : initial;
  }, [analyzeSafely, config.scoring]);

  const scoreOriginalLine = useCallback(async () => {
    if (!moment) return { accuracy: null, moves: [] as VariantLineMove[], trend: null };
    const rules = await runtime.createRules(moment.fen);
    const scores: VariantMoveScore[] = [];
    const trendDecisions: VariantTrendDecision[] = [];
    const moves: VariantLineMove[] = [];
    let userDecisionCount = 0;
    let lastMoveSide: VariantSide | null = null;
    try {
      for (const uci of moment.masterLineUci) {
        if (rules.isGameOver() || userDecisionCount >= REQUIRED_USER_MOVES) break;
        const isUserSide = rules.sideToMove() === trainSide;
        const san = rules.sanForMove(uci) ?? uci;
        if (isUserSide) {
          if (config.scoring.mode === "unscored") {
            if (!rules.applyMove(uci)) break;
            lastMoveSide = trainSide;
            userDecisionCount += 1;
            moves.push({ san, side: "user", uci });
            continue;
          }
          const beforeFen = rules.fen();
          const before = await analyzeSafely(beforeFen);
          if (!rules.applyMove(uci)) break;
          lastMoveSide = trainSide;
          const afterFen = rules.fen();
          const after = await analyzeSafely(afterFen);
          const score = scoreMoveIfAvailable(before, after, uci);
          if (score) scores.push(score);
          userDecisionCount += 1;
          const trendDecision = await resolveTrendDecision({
            after,
            afterFen,
            before,
            beforeFen,
            playedMoveUci: uci,
          });
          if (trendDecision) trendDecisions.push(trendDecision);
          moves.push({ san, side: "user", uci });
        } else {
          if (!rules.applyMove(uci)) break;
          lastMoveSide = opponentSide;
          moves.push({ san, side: "opponent", uci });
        }
      }
      return {
        accuracy: scores.length > 0 ? scoreVariantLine(scores).accuracy : null,
        moves,
        trend:
          config.scoring.mode === "trend"
            ? scoreVariantTrendLine(trendDecisions, config.scoring.policy, {
                completedWinSource:
                  rules.isGameOver() && didSideWinResult(rules.result(), trainSide)
                    ? lastMoveSide === trainSide
                      ? "trainee"
                      : "opponent"
                    : undefined,
              })
            : null,
      };
    } finally {
      rules.dispose();
    }
  }, [analyzeSafely, config.scoring, moment, opponentSide, resolveTrendDecision, runtime, trainSide]);

  const finalizeLine = useCallback(async ({
    terminal = false,
    terminalMoveSide = null,
  }: {
    terminal?: boolean;
    terminalMoveSide?: VariantSide | null;
  } = {}) => {
    if (status === "scoring") return;
    setLineTerminal(terminal);
    setStatus("scoring");
    setMessage("Comparing your line with the original game...");
    const original = await scoreOriginalLine();
    const user =
      userMoveScoresRef.current.length > 0 ? scoreVariantLine(userMoveScoresRef.current).accuracy : null;
    const userTrend =
      config.scoring.mode === "trend"
        ? scoreVariantTrendLine(userTrendDecisionsRef.current, config.scoring.policy, {
            completedWinSource:
              terminal && didSideWinResult(runtime.rules()?.result(), trainSide)
                ? terminalMoveSide === trainSide
                  ? "trainee"
                  : "opponent"
                : undefined,
          })
        : null;
    const comparison =
      config.scoring.mode === "trend"
        ? compareVariantTrendLines({
            original: original.trend,
            policy: config.scoring.policy,
            user: userTrend,
          })
        : config.scoring.mode === "accuracy"
          ? compareVariantLineAccuracies({
            originalAccuracy: original.accuracy,
            userAccuracy: user,
          })
          : { outplayedOriginal: false };
    const nextReview: VariantLineReview = {
      earnedProgressPoint: comparison.outplayedOriginal,
      originalAccuracy: config.scoring.mode === "unscored" ? null : original.accuracy,
      originalMoves: original.moves,
      originalTrend: original.trend,
      outplayedOriginal: comparison.outplayedOriginal,
      userAccuracy: config.scoring.mode === "unscored" ? null : user,
      userMoves: [...lineMovesRef.current],
      userTrend,
    };
    let nextUserRevealLine: VariantLineReplayResultAlias | null = null;
    if (moment) {
      try {
        const replay = await replayVariantLine({
          fen: moment.fen,
          movesUci: lineMovesRef.current.map((move) => move.uci),
          variant: config.variant,
        });
        nextUserRevealLine = {
          ...replay,
          moves: replay.moves,
        };
      } catch {
        nextUserRevealLine = null;
      }
    }
    setUserRevealLine(nextUserRevealLine);
    setReview(nextReview);
    setTrendRevealStage(0);
    setReviews((current) => [...current, nextReview]);
    setMessage(
      config.scoring.mode === "unscored"
        ? "Your Atomic line is ready to review."
        : config.scoring.mode === "trend" && userTrend
        ? "Your performance comparison is ready."
        : original.accuracy === null
        ? "Your line is ready. The original reference could not be fully analyzed."
        : "Your line was compared with the original continuation.",
    );
    setStatus("playing");
    setPhase("summary");
  }, [config.scoring, config.variant, moment, runtime, scoreOriginalLine, status, trainSide]);

  useEffect(() => {
    if (phase !== "summary" || config.scoring.mode !== "trend" || !review?.userTrend) return;
    const timers = [
      window.setTimeout(() => setTrendRevealStage(1), 180),
      window.setTimeout(() => setTrendRevealStage(2), 780),
      window.setTimeout(() => setTrendRevealStage(3), 1380),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [config.scoring.mode, phase, review]);

  const playUserMove = useCallback(
    async (move: VariantLegalMove) => {
      const rules = runtime.rules();
      if (!rules) return;
      const historicalContinuation = resolveVariantHistoricalContinuation({
        historicalLine: moment?.masterLineUci ?? [],
        playedLine: lineMovesRef.current,
        playedMoveUci: move.uci,
      });
      setStatus("replying");
      setMessage("Fairy Stockfish is reviewing your move...");
      const nextUserCount = userMoveCount + 1;
      const userMoveCommittedAt = performance.now();
      const turn = await runVariantPlayTurn({
        analyze: analyzeSafely,
        capabilities: config.capabilities,
        move,
        preferredReplyUci: historicalContinuation.preferredReplyUci,
        onReplyCommitted: (reply) => {
          const opponentMove: VariantLineMove = { san: reply.san, side: "opponent", uci: reply.uci };
          lineMovesRef.current = [...lineMovesRef.current, opponentMove];
          setLineMoves(lineMovesRef.current);
          playLastMoveRef.current = variantMoveLastMoveSquares(reply) as ChessgroundKey[];
          setBoardState({ includeFen: true });
          playMoveSound(reply.san);
          if (
            historicalContinuation.preferredReplyUci &&
            areVariantUciMovesEqual(reply.uci, historicalContinuation.preferredReplyUci)
          ) {
            const playerName =
              set.metadata.trainSide === "white" ? set.metadata.white : set.metadata.black;
            noticeSeqRef.current += 1;
            setEphemeralNotice({
              expiresAt: Date.now() + 1900,
              id: noticeSeqRef.current,
              text: `Matched ${playerName}'s move. Continuing in ${playerName}'s game line.`,
              tone: "success",
            });
          }
        },
        onUserCommitted: (userMove) => {
          const nextUserMove: VariantLineMove = { san: userMove.san, side: "user", uci: userMove.uci };
          lineMovesRef.current = [...lineMovesRef.current, nextUserMove];
          setLineMoves(lineMovesRef.current);
          setUserMoveCount(nextUserCount);
          playLastMoveRef.current = variantMoveLastMoveSquares(move) as ChessgroundKey[];
          setSelectedPocketRole(null);
          setBoardState({ includeFen: true });
          playMoveSound(move.san);
        },
        rules,
        shouldStopAfterUser: (terminal) => nextUserCount >= REQUIRED_USER_MOVES || terminal,
        waitBeforeReply: () =>
          wait(
            presentation.resolveReplyDelayMs(
              performance.now() - userMoveCommittedAt,
            ),
          ),
      });
      if (!turn.userApplied) {
        setStatus("error");
        setMessage(`That ${config.label} move is no longer legal.`);
        return;
      }
      if (config.scoring.mode === "accuracy") {
        const userScore = scoreMoveIfAvailable(turn.before, turn.after, move.uci);
        if (userScore) userMoveScoresRef.current = [...userMoveScoresRef.current, userScore];
      }
      if (config.scoring.mode === "trend") {
        const trendDecision = await resolveTrendDecision({ ...turn, playedMoveUci: move.uci });
        if (trendDecision) {
          userTrendDecisionsRef.current = [...userTrendDecisionsRef.current, trendDecision];
        }
      }
      if (nextUserCount >= REQUIRED_USER_MOVES || turn.terminalAfterUser) {
        await finalizeLine({ terminal: turn.terminalAfterUser, terminalMoveSide: trainSide });
        return;
      }
      if (!turn.reply) {
        await finalizeLine({
          terminal: turn.terminalAfterReply,
          terminalMoveSide: turn.terminalAfterUser ? trainSide : opponentSide,
        });
        return;
      }
      if (turn.terminalAfterReply) {
        await finalizeLine({ terminal: true, terminalMoveSide: opponentSide });
        return;
      }
      setStatus("playing");
      setMessage("Your turn.");
    },
    [analyzeSafely, config.capabilities, config.label, config.scoring.mode, finalizeLine, moment, opponentSide, playMoveSound, presentation, resolveTrendDecision, runtime, set, setBoardState, trainSide, userMoveCount],
  );

  useEffect(() => {
    if (!ephemeralNotice) return;
    const remainingMs = ephemeralNotice.expiresAt - Date.now();
    if (remainingMs <= 0) {
      setEphemeralNotice(null);
      return;
    }
    const timer = setTimeout(() => {
      setEphemeralNotice((current) => (current?.id === ephemeralNotice.id ? null : current));
    }, remainingMs);
    return () => clearTimeout(timer);
  }, [ephemeralNotice]);

  useEffect(() => {
    playUserMoveRef.current = (move) => {
      void playUserMove(move);
    };
  }, [playUserMove]);

  const handleMove = useCallback(
    (from: ChessgroundKey, to: ChessgroundKey, promotion?: string) => {
      if (phase === "reveal") {
        handleRevealMoveRef.current(from, to, promotion);
        return;
      }
      const rules = runtime.rules();
      if (!rules || status !== "playing" || phase !== "play") return;
      const move = chooseVariantBoardMove(rules.legalMoves(), from, to, promotion);
            if (!move) {
              setSelectedPocketRole(null);
              setBoardState({ includeFen: true });
              return;
      }
      void playUserMove(move);
    },
    [phase, playUserMove, runtime, setBoardState, status],
  );

  useEffect(() => {
    startAudioUnlockTracking();
    const stopAudioWarmup = warmAudioContextOnFirstGesture(audioRef);
    return () => {
      stopAudioWarmup();
      closeUnlockedAudioContext(audioRef);
    };
  }, []);

  useEffect(() => {
    handleMoveRef.current = handleMove;
  }, [handleMove]);

  useEffect(() => {
    let cancelled = false;
    void runtime
      .initializeEngine()
      .then(() => {
        if (cancelled) return;
        if (
          runtime.rules() &&
          phaseRef.current === "play" &&
          statusRef.current === "playing"
        ) {
          setMessage("Your turn.");
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setStatus("error");
        setMessage(error instanceof Error ? error.message : "Could not load Fairy Stockfish.");
      });
    return () => {
      cancelled = true;
      runtime.dispose();
    };
  }, [runtime]);

  useEffect(() => {
    if (!moment) return;
    let cancelled = false;
    setReview(null);
    setLineMoves([]);
    setLineEndedByUser(false);
    setLineTerminal(false);
    setUserMoveCount(0);
    setResetsRemaining(RESET_LIMIT);
    setPhase("play");
    setAnalysisResult(null);
    setAnalysisBestMoveSan(null);
    setUserRevealLine(null);
    setSavedVariations({});
    setFullGameCursor(moment.ply);
    setBranchMode(false);
    setBranchAnchorPly(null);
    setBranchLineId(null);
    setBranchCursor(0);
    setRevealFen(moment.fen);
    userMoveScoresRef.current = [];
    userTrendDecisionsRef.current = [];
    lineMovesRef.current = [];
    playLastMoveRef.current = undefined;
    setStatus("loading");
    setMessage(`Loading ${config.label} position...`);
    runtime.disposeRules();
    void runtime.createRules(moment.fen)
      .then((rules) => {
        if (cancelled) {
          rules.dispose();
          return;
        }
        runtime.activateRules(rules);
        setBoardState({ includeFen: true });
        setStatus("playing");
        setMessage(
          runtime.hasEngine()
            ? "Your turn."
            : `Your turn. NNUE Fairy Stockfish is loading in the background.`,
        );
      })
      .catch((error) => {
        if (cancelled) return;
        setStatus("error");
        setMessage(error instanceof Error ? error.message : `Could not load ${config.label} rules.`);
      });
    return () => {
      cancelled = true;
      runtime.disposeRules();
    };
  }, [config.label, moment, runtime, setBoardState]);

  useEffect(() => {
    if (!boardRef.current || cgRef.current || !initialMomentFenRef.current) return;
    const config: ChessgroundConfig = {
      fen: initialMomentFenRef.current,
      coordinates: true,
      orientation: boardOrientationRef.current,
      blockTouchScroll: true,
      trustAllEvents: false,
      highlight: { check: true, lastMove: true },
      drawable: STOCKFISH_BEST_MOVE_DRAWABLE,
      movable: {
        color: undefined,
        dests: new Map(),
        free: false,
        showDests: true,
        events: {
          after: (from, to, metadata) =>
            handleMoveRef.current(
              from,
              to,
              (metadata as { promotion?: string } | undefined)?.promotion,
            ),
        },
      },
      premovable: { enabled: false },
      draggable: { enabled: false, distance: 3, autoDistance: true, showGhost: true },
      selectable: { enabled: false },
    };
    cgRef.current = Chessground(boardRef.current, config);
    setBoardState();
    return () => {
      cgRef.current?.destroy();
      cgRef.current = null;
    };
  }, [setBoardState]);

  useEffect(() => {
    setBoardState();
  }, [boardOrientation, phase, setBoardState, status]);

  useEffect(() => {
    const destinations = selectedPocketRole ? legalDrops[selectedPocketRole] : [];
    cgRef.current?.set({
      highlight: {
        custom: new Map(destinations.map((key) => [key as ChessgroundKey, "move-dest"])),
      },
    });
  }, [legalDrops, selectedPocketRole]);

  useEffect(() => {
    const syncSettings = () => {
      setShowBestMoveArrow(readQuickPlaySettings().showBestMoveArrow);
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
    if (!cgRef.current || phase !== "reveal") {
      cgRef.current?.setAutoShapes([]);
      return;
    }
    const comparisonShapes: ReturnType<typeof variantReplayMoveShape>[] = [];
    if (moment && userRevealLine) {
      const divergenceOffset = findVariantLineDivergenceOffset(
        set.fullGameMoves,
        moment.ply,
        userRevealLine.moves,
      );
      const divergencePly = moment.ply + divergenceOffset;
      if (divergenceOffset >= 0 && !branchMode && fullGameCursor === divergencePly) {
        const originalMove = set.fullGameMoves[divergencePly];
        const userMove = userRevealLine.moves[divergenceOffset];
        if (originalMove) {
          comparisonShapes.push(
            variantReplayMoveShape(originalMove, QUICK_PLAY_ORIGINAL_FORK_BRUSH, 1),
          );
        }
        if (userMove) {
          comparisonShapes.push(
            variantReplayMoveShape(userMove, QUICK_PLAY_USER_LINE_FORK_BRUSH, 0.72),
          );
        }
      }
    }
    const bestMove =
      showBestMoveArrow && analysisResultFenRef.current === revealFen && analysisResult?.bestMoveUci
        ? revealLegalMoves.find((move) =>
            areVariantUciMovesEqual(move.uci, analysisResult.bestMoveUci),
          ) ?? null
        : null;
    cgRef.current.setAutoShapes(
      bestMove
        ? [
            ...comparisonShapes,
            variantBestMoveShape(
              bestMove,
              revealRulesRef.current?.sideToMove() ?? trainSide,
              0.48,
            ),
          ]
        : comparisonShapes,
    );
  }, [
    analysisResult,
    branchMode,
    fullGameCursor,
    moment,
    phase,
    revealFen,
    revealLegalMoves,
    set.fullGameMoves,
    showBestMoveArrow,
    trainSide,
    userRevealLine,
  ]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const releasePocketSelection = (event: PointerEvent) => {
      if (!selectedPocketRoleRef.current) return;
      if (!(event.target instanceof Element) || !event.target.closest("piece")) return;
      setSelectedPocketRole(null);
    };
    board.addEventListener("pointerdown", releasePocketSelection, true);
    return () => board.removeEventListener("pointerdown", releasePocketSelection, true);
  }, []);

  useEffect(() => {
    if (phase !== "reveal" || !analysisEnabled || !revealFen) return;
    if (revealPositionTerminal !== false) {
      setAnalysisResult(null);
      setAnalysisBestMoveSan(null);
      setAnalysisLoading(false);
      return;
    }
    const controller = new AbortController();
    const targetDepth = analysisTargetDepthByFen[revealFen] ?? config.reviewAnalysisDepth;
    if (analysisResultFenRef.current !== revealFen) {
      setAnalysisResult(null);
      setAnalysisBestMoveSan(null);
    }
    setAnalysisLoading(true);
    const showAnalysisResult = async (result: VariantAnalysisResult) => {
      if (controller.signal.aborted) return;
      if (
        analysisResultFenRef.current === revealFen &&
        result.depthReached < analysisResultDepthRef.current
      ) {
        return;
      }
      const bestMoveRequest = ++analysisBestMoveRequestRef.current;
      analysisResultFenRef.current = revealFen;
      analysisResultDepthRef.current = result.depthReached;
      setAnalysisResult(result);
      if (!result.bestMoveUci) {
        analysisBestMoveSanFenRef.current = revealFen;
        setAnalysisBestMoveSan(null);
        return;
      }
      setAnalysisBestMoveSan(normalizeVariantUci(result.bestMoveUci));
      const revealRules = await runtime.createRules(revealFen);
      try {
        if (
          !controller.signal.aborted &&
          analysisResultFenRef.current === revealFen &&
          analysisBestMoveRequestRef.current === bestMoveRequest
        ) {
          analysisBestMoveSanFenRef.current = revealFen;
          setAnalysisBestMoveSan(
            revealRules.sanForMove(normalizeVariantUci(result.bestMoveUci)) ?? result.bestMoveUci,
          );
        }
      } finally {
        revealRules.dispose();
      }
    };
    void analyzeRevealSafely(revealFen, controller.signal, targetDepth, (result) => {
      void showAnalysisResult(result);
    })
      .then(async (result) => {
        if (controller.signal.aborted) return;
        await showAnalysisResult(result);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAnalysisLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [
    analysisEnabled,
    analysisTargetDepthByFen,
    analyzeRevealSafely,
    config.reviewAnalysisDepth,
    phase,
    revealFen,
    revealPositionTerminal,
    runtime,
  ]);

  const resetMoment = useCallback(() => {
    if (!moment || resetsRemaining <= 0 || status === "replying" || status === "scoring") return;
    setResetsRemaining((current) => Math.max(0, current - 1));
    setReview(null);
    setLineMoves([]);
    setLineEndedByUser(false);
    setLineTerminal(false);
    setUserMoveCount(0);
    setAnalysisResult(null);
    setAnalysisBestMoveSan(null);
    setUserRevealLine(null);
    setSavedVariations({});
    setFullGameCursor(moment.ply);
    setBranchMode(false);
    setBranchAnchorPly(null);
    setBranchLineId(null);
    setBranchCursor(0);
    setRevealFen(moment.fen);
    setPhase("play");
    userMoveScoresRef.current = [];
    userTrendDecisionsRef.current = [];
    lineMovesRef.current = [];
    playLastMoveRef.current = undefined;
    setStatus("loading");
    setMessage(`Resetting ${config.label} position...`);
    runtime.disposeRules();
    void runtime.createRules(moment.fen)
      .then((rules) => {
        runtime.activateRules(rules);
        setBoardState({ includeFen: true });
        setStatus(runtime.hasEngine() ? "playing" : "loading");
        setMessage(runtime.hasEngine() ? "Your turn." : "Waiting for Fairy Stockfish...");
      })
      .catch((error) => {
        setStatus("error");
        setMessage(error instanceof Error ? error.message : `Could not reset ${config.label} position.`);
      });
  }, [config.label, moment, resetsRemaining, runtime, setBoardState, status]);

  const finished = useRef(false);
  const completeSession = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    if (config.scoring.mode === "unscored") {
      setComplete(true);
      return;
    }
    const nextProgress = recordVariantRatingSparringProgress({
      attemptsDelta: reviews.length,
      bucket: set.metadata.sampledBucket,
      outplayedDelta: outplayedCount,
      variant: config.variant,
    }, owner);
    const performanceScores =
      config.scoring.mode === "trend"
        ? reviews
            .map((entry) => entry.userTrend?.score ?? null)
            .filter((score): score is number => score !== null)
        : config.scoring.mode === "accuracy"
          ? reviews
            .map((entry) => entry.userAccuracy)
            .filter((score): score is number => score !== null)
          : [];
    const averagePerformance =
      performanceScores.reduce((sum, score) => sum + score, 0) /
      Math.max(1, performanceScores.length);
    const sessionEntry: TrainingSessionEntry = {
      id: `${config.variant}-rating-sparring-session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
      mode: "set",
      setId: set.id,
      setTitle: set.title,
      setAccuracy: Math.round(averagePerformance * 10) / 10,
      completedPuzzles: reviews.length,
      topCriticalCount: 0,
      focus: null,
      openingStats: [],
    };
    appendTrainingSession(sessionEntry);
    recordDailyQuestSession(sessionEntry);
    setProgress(nextProgress);
    onCloudProgress?.({
      attemptsDelta: reviews.length,
      bucket: set.metadata.sampledBucket,
      outplayedDelta: outplayedCount,
    });
    setComplete(true);
  }, [config.scoring.mode, config.variant, onCloudProgress, owner, outplayedCount, reviews, set.id, set.metadata.sampledBucket, set.title]);

  const nextPosition = useCallback(() => {
    if (momentIndex + 1 < set.moments.length) {
      setMomentIndex((current) => current + 1);
      return;
    }
    completeSession();
  }, [completeSession, momentIndex, set.moments.length]);

  const syncRevealPosition = useCallback(
    (fen: string, move?: VariantReplayMove) => {
      setRevealFen(fen);
      const token = revealRulesTokenRef.current + 1;
      revealRulesTokenRef.current = token;
      revealRulesRef.current?.dispose();
      revealRulesRef.current = null;
      setRevealLegalMoves([]);
      setRevealPositionTerminal(null);
      cgRef.current?.set({
        fen,
        lastMove: move ? (variantMoveLastMoveSquares(move) as ChessgroundKey[]) : undefined,
        orientation: boardOrientationRef.current,
        turnColor: fen.split(/\s+/)[1] === "b" ? "black" : "white",
        movable: { color: undefined, dests: new Map(), free: false, showDests: true },
        draggable: { enabled: false },
        selectable: { enabled: false },
      });
      if (move) playMoveSound(move.san);

      void runtime.createRules(fen).then((rules) => {
        if (revealRulesTokenRef.current !== token || phaseRef.current !== "reveal") {
          rules.dispose();
          return;
        }
        revealRulesRef.current = rules;
        const legalMoves = rules.legalMoves();
        setRevealLegalMoves(legalMoves);
        setPockets(rules.pockets());
        setLegalDrops(config.capabilities.drops ? rules.legalDrops() : EMPTY_DROPS);
        const terminal = rules.isGameOver() || legalMoves.length === 0;
        setRevealPositionTerminal(terminal);
        const movable = !terminal;
        cgRef.current?.set({
          fen,
          orientation: boardOrientationRef.current,
          turnColor: rules.sideToMove(),
          movable: {
            color: movable ? rules.sideToMove() : undefined,
            dests: movable ? toVariantBoardDests(legalMoves) : new Map(),
            free: false,
            showDests: movable,
            events: {
              after: (from, to, metadata) =>
                handleMoveRef.current(
                  from,
                  to,
                  (metadata as { promotion?: string } | undefined)?.promotion,
                ),
              afterNewPiece: (role, key) => {
                const move = chooseVariantDropMove(legalMoves, role as VariantPocketRole, key);
                if (move) handleRevealLegalMoveRef.current(move);
              },
            },
          },
          draggable: { enabled: movable, distance: 3, autoDistance: true, showGhost: true },
          selectable: { enabled: movable },
          events: {
            select: (key) => {
              const role = selectedPocketRoleRef.current;
              const move = role ? chooseVariantDropMove(legalMoves, role, key) : null;
              if (move) handleRevealLegalMoveRef.current(move);
              else if (role) setSelectedPocketRole(null);
            },
          },
        });
      });
    },
    [config.capabilities.drops, playMoveSound, runtime],
  );

  const openMainlinePly = useCallback(
    (ply: number, options?: { playSound?: boolean }) => {
      const resolvedPly = Math.max(0, Math.min(ply, set.fullGameFens.length - 1));
      const move = resolvedPly > 0 ? set.fullGameMoves[resolvedPly - 1] : undefined;
      branchModeRef.current = false;
      branchAnchorPlyRef.current = null;
      branchLineIdRef.current = null;
      branchCursorRef.current = 0;
      branchMovesRef.current = [];
      branchBaseFenRef.current = null;
      setBranchMode(false);
      setBranchAnchorPly(null);
      setBranchLineId(null);
      setBranchCursor(0);
      setBranchMoves([]);
      setBranchBaseFen(null);
      setFullGameCursor(resolvedPly);
      syncRevealPosition(
        set.fullGameFens[resolvedPly] ?? moment?.fen ?? "",
        options?.playSound ? move : undefined,
      );
    },
    [moment?.fen, set.fullGameFens, set.fullGameMoves, syncRevealPosition],
  );

  const openVariationStep = useCallback(
    (anchorPly: number, lineId: string, step: number, options?: { playSound?: boolean }) => {
      if (lineId === userRevealLineId && userRevealLine && moment) {
        // User trial: step is notation-local (relative to divergence anchor).
        const divergenceOffset = anchorPly - moment.ply;
        const replayStep = divergenceOffset + step;
        const resolvedStep = Math.max(0, Math.min(replayStep, userRevealLine.fens.length - 1));
        const move = replayStep > 0 ? userRevealLine.moves[replayStep - 1] : undefined;
        branchModeRef.current = true;
        branchAnchorPlyRef.current = anchorPly;
        branchLineIdRef.current = lineId;
        branchCursorRef.current = step;
        branchMovesRef.current = userRevealLine.moves.slice(divergenceOffset);
        branchBaseFenRef.current = set.fullGameFens[anchorPly] ?? moment.fen;
        setBranchMode(true);
        setBranchAnchorPly(anchorPly);
        setBranchLineId(lineId);
        setBranchCursor(step);
        setBranchMoves(userRevealLine.moves.slice(divergenceOffset));
        setBranchBaseFen(set.fullGameFens[anchorPly] ?? moment.fen);
        setFullGameCursor(anchorPly);
        syncRevealPosition(
          userRevealLine.fens[resolvedStep] ?? set.fullGameFens[anchorPly] ?? moment.fen,
          options?.playSound ? move : undefined,
        );
        return;
      }

      // Analysis variation: reconstruct FEN by replaying from baseFen.
      const key = variantAnchorKey(anchorPly);
      const group = savedVariations[key];
      const savedLine = group?.lines.find((l) => l.id === lineId);
      const sourceMovesAll = branchLineIdRef.current === lineId && branchMovesRef.current.length
        ? branchMovesRef.current
        : savedLine?.moves ?? [];
      const baseFen = branchLineIdRef.current === lineId
        ? (branchBaseFenRef.current ?? group?.baseFen ?? set.fullGameFens[anchorPly] ?? moment?.fen ?? "")
        : (group?.baseFen ?? set.fullGameFens[anchorPly] ?? moment?.fen ?? "");
      if (!sourceMovesAll.length && step > 0) return;
      const cappedStep = Math.max(0, Math.min(step, sourceMovesAll.length));
      const move = cappedStep > 0 ? sourceMovesAll[cappedStep - 1] : undefined;

      // Reconstruct the board FEN by replaying from baseFen.
      // We use the fens stored in the replay result; since we no longer store them
      // on savedVariations directly we fall back to replayVariantLine async.
      // For synchronous navigation (prev/next clicks) we can use the cached replay.
      // The board will update after the async replayVariantLine settles.
      // For now, keep the sync path: use revealFen at the anchor for step 0.
      const targetFen = cappedStep === 0
        ? (set.fullGameFens[anchorPly] ?? moment?.fen ?? "")
        : "";  // will be set by the async path below

      branchModeRef.current = true;
      branchAnchorPlyRef.current = anchorPly;
      branchLineIdRef.current = lineId;
      branchCursorRef.current = cappedStep;
      branchMovesRef.current = sourceMovesAll;
      branchBaseFenRef.current = baseFen;
      setBranchMode(true);
      setBranchAnchorPly(anchorPly);
      setBranchLineId(lineId);
      setBranchCursor(cappedStep);
      setBranchMoves(sourceMovesAll);
      setBranchBaseFen(baseFen);
      setFullGameCursor(anchorPly);

      if (cappedStep === 0) {
        syncRevealPosition(targetFen, options?.playSound ? move : undefined);
        return;
      }

      // Async: replay from baseFen to get the exact FEN at cappedStep.
      const movesUci = sourceMovesAll.slice(0, cappedStep).map((m) => m.uci);
      void replayVariantLine({
        fen: baseFen,
        movesUci,
        variant: config.variant,
      }).then((result) => {
        const stepFen = result.fens[result.fens.length - 1] ?? baseFen;
        syncRevealPosition(stepFen, options?.playSound ? result.moves.at(-1) : undefined);
      });
    },
    [
      config.variant,
      moment,
      savedVariations,
      set.fullGameFens,
      syncRevealPosition,
      userRevealLine,
      userRevealLineId,
    ],
  );

  const handleRevealLegalMove = useCallback(
    async (selectedMove: VariantLegalMove) => {
      // Advance along mainline if this matches the expected next game move.
      if (!branchModeRef.current && fullGameCursor !== null) {
        const expectedMainlineMove = set.fullGameMoves[fullGameCursor];
        if (expectedMainlineMove?.uci === selectedMove.uci) {
          openMainlinePly(fullGameCursor + 1, { playSound: true });
          return;
        }
      }

      // Advance along the current branch if this matches the expected next branch move.
      if (branchModeRef.current && branchLineIdRef.current) {
        const idx = branchCursorRef.current;
        const currentMove = branchMovesRef.current[idx];
        if (currentMove?.uci === selectedMove.uci) {
          openVariationStep(
            branchAnchorPlyRef.current ?? (fullGameCursor ?? moment?.ply ?? 0),
            branchLineIdRef.current,
            idx + 1,
            { playSound: true },
          );
          return;
        }
      }

      if (!branchModeRef.current) {
        const anchorPly = fullGameCursor ?? moment?.ply ?? 0;
        if (userRevealLine && moment) {
          const divergenceOffset = findVariantLineDivergenceOffset(
            set.fullGameMoves,
            moment.ply,
            userRevealLine.moves,
          );
          if (
            divergenceOffset >= 0 &&
            anchorPly === moment.ply + divergenceOffset &&
            userRevealLine.moves[divergenceOffset]?.uci === selectedMove.uci
          ) {
            openVariationStep(anchorPly, userRevealLineId, 1, { playSound: true });
            return;
          }
        }
        const matchingLine = getVariationAtAnchor(anchorPly).find(
          (line) => line.moves[0]?.uci === selectedMove.uci,
        );
        if (matchingLine) {
          openVariationStep(anchorPly, matchingLine.id, 1, { playSound: true });
          return;
        }
      }

      // Diverging move — build a new or forked line using Standard's algorithm:
      // candidate = prefix[0..idx] + [newMove], then compute content-hash ID.
      const anchorPly = branchModeRef.current && branchAnchorPlyRef.current !== null
        ? branchAnchorPlyRef.current
        : (fullGameCursor ?? moment?.ply ?? 0);
      const baseFen = branchBaseFenRef.current ?? set.fullGameFens[anchorPly] ?? moment?.fen ?? revealFen;
      const idx = branchModeRef.current ? branchCursorRef.current : 0;
      const sourceMoves = branchModeRef.current ? branchMovesRef.current : [];
      // Compute content-hash ID — same approach as Standard's buildVariationId.
      const anchor = { section: "fullgame" as const, ply: anchorPly };
      const key = variantAnchorKey(anchorPly);
      const anchorLines = savedVariations[key]?.lines ?? [];
      const currentLineId = branchLineIdRef.current;

      // Check if another existing line already has this exact move sequence.
      const branch = await buildVariantAnalysisBranch({
        anchorPly,
        baseFen,
        currentLineId: resolveVariantEditableBranchLineId(currentLineId, userRevealLineId),
        cursor: idx,
        existingLines: anchorLines,
        selectedMove,
        sourceMoves,
        variant: config.variant,
      });
      const nextLineId = branch.lineId;
      const mergedMoves = branch.moves;
      const nextCursor = mergedMoves.length;

      // Persist to savedVariations (Standard's setSavedVariations pattern).
      setSavedVariations((prev) => {
        const existingGroup = prev[key];
        const existingLines = existingGroup?.lines ?? [];
        const existingIdx = existingLines.findIndex((line) => line.id === nextLineId);
        const nextLine: VariantVariationLineAlias = {
          id: nextLineId,
          moves: mergedMoves,
          kind: "analysis",
          label: existingLines[existingIdx]?.label ?? "Analysis",
        };
        const nextLines = [...existingLines];
        if (existingIdx === -1) nextLines.push(nextLine);
        else nextLines[existingIdx] = nextLine;
        return {
          ...prev,
          [key]: { anchor, baseFen, lines: nextLines },
        };
      });

      // Update all live branch refs and state.
      branchModeRef.current = true;
      branchAnchorPlyRef.current = anchorPly;
      branchLineIdRef.current = nextLineId;
      branchCursorRef.current = nextCursor;
      branchMovesRef.current = mergedMoves;
      branchBaseFenRef.current = baseFen;
      setBranchMode(true);
      setBranchAnchorPly(anchorPly);
      setBranchLineId(nextLineId);
      setBranchCursor(nextCursor);
      setBranchMoves(mergedMoves);
      setBranchBaseFen(baseFen);
      setFullGameCursor(anchorPly);
      syncRevealPosition(branch.finalFen, mergedMoves.at(-1));
    },
    [
      config.variant,
      fullGameCursor,
      getVariationAtAnchor,
      moment,
      openMainlinePly,
      openVariationStep,
      revealFen,
      savedVariations,
      set.fullGameFens,
      set.fullGameMoves,
      syncRevealPosition,
      userRevealLine,
      userRevealLineId,
    ],
  );

  useEffect(() => {
    handleRevealMoveRef.current = (from, to, promotion) => {
      const rules = revealRulesRef.current;
      const selectedMove = rules
        ? chooseVariantBoardMove(rules.legalMoves(), from, to, promotion)
        : null;
      if (!selectedMove) {
        syncRevealPosition(revealFen);
        return;
      }
      void handleRevealLegalMove(selectedMove);
    };
    handleRevealLegalMoveRef.current = (move) => {
      void handleRevealLegalMove(move);
    };
  }, [handleRevealLegalMove, revealFen, syncRevealPosition]);

  const enterReveal = useCallback(() => {
    setPhase("reveal");
    openMainlinePly(moment?.ply ?? 0);
  }, [moment?.ply, openMainlinePly]);

  const openActiveBranchStep = useCallback(
    (step: number, options?: { playSound?: boolean }) => {
      if (!activeBranch) return;
      openVariationStep(activeBranch.anchorPly, activeBranch.id, step, options);
    },
    [activeBranch, openVariationStep],
  );

  const handleRevealFirst = useCallback(() => {
    if (branchMode) openActiveBranchStep(0, { playSound: true });
    else openMainlinePly(0, { playSound: true });
  }, [branchMode, openActiveBranchStep, openMainlinePly]);

  const handleRevealPrevious = useCallback(() => {
    if (branchMode) {
      if (branchCursor <= 0) return;
      if (branchCursor === 1) {
        openMainlinePly(activeBranch?.anchorPly ?? moment?.ply ?? 0, { playSound: true });
        return;
      }
      openActiveBranchStep(branchCursor - 1, { playSound: true });
      return;
    }
    openMainlinePly((fullGameCursor ?? 0) - 1, { playSound: true });
  }, [
    activeBranch?.anchorPly,
    branchCursor,
    branchMode,
    fullGameCursor,
    moment?.ply,
    openActiveBranchStep,
    openMainlinePly,
  ]);

  const handleRevealNext = useCallback(() => {
    if (branchMode) openActiveBranchStep(branchCursor + 1, { playSound: true });
    else openMainlinePly((fullGameCursor ?? 0) + 1, { playSound: true });
  }, [branchCursor, branchMode, fullGameCursor, openActiveBranchStep, openMainlinePly]);

  const handleRevealLast = useCallback(() => {
    if (branchMode) openActiveBranchStep(activeBranch?.replay.moves.length ?? 0, { playSound: true });
    else openMainlinePly(set.fullGameFens.length - 1, { playSound: true });
  }, [activeBranch?.replay.moves.length, branchMode, openActiveBranchStep, openMainlinePly, set.fullGameFens.length]);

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
        const canAdvance = branchMode
          ? branchCursor < (activeBranch?.replay.moves.length ?? 0)
          : (fullGameCursor ?? 0) < set.fullGameFens.length - 1;
        if (!canAdvance) return;
        lastWheelStepAtRef.current = now;
        handleRevealNext();
        return;
      }
      const canGoBack = branchMode ? branchCursor > 0 : (fullGameCursor ?? 0) > 0;
      if (!canGoBack) return;
      lastWheelStepAtRef.current = now;
      handleRevealPrevious();
    };
    boardShell.addEventListener("wheel", handler, { passive: false });
    return () => boardShell.removeEventListener("wheel", handler);
  }, [
    activeBranch?.replay.moves.length,
    branchCursor,
    branchMode,
    fullGameCursor,
    handleRevealNext,
    handleRevealPrevious,
    phase,
    set.fullGameFens.length,
  ]);

  useEffect(() => {
    if (phase !== "reveal") return;
    const handler = (event: KeyboardEvent) => {
      const isNextKey =
        event.key === "ArrowRight" ||
        event.key === ">" ||
        (event.key === "." && event.shiftKey);
      const isPreviousKey =
        event.key === "ArrowLeft" ||
        event.key === "<" ||
        (event.key === "," && event.shiftKey);
      const isFirstKey = event.key === "ArrowUp";
      const isLastKey = event.key === "ArrowDown";

      if (isNextKey) {
        event.preventDefault();
        handleRevealNext();
      } else if (isPreviousKey) {
        event.preventDefault();
        handleRevealPrevious();
      } else if (isFirstKey) {
        event.preventDefault();
        handleRevealFirst();
      } else if (isLastKey) {
        event.preventDefault();
        handleRevealLast();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    handleRevealFirst,
    handleRevealLast,
    handleRevealNext,
    handleRevealPrevious,
    phase,
  ]);

  useEffect(
    () => () => {
      revealRulesTokenRef.current += 1;
      revealRulesRef.current?.dispose();
      revealRulesRef.current = null;
    },
    [],
  );

  // Build variationsByAnchorPly using Standard's exact model:
  // collect all anchors from savedVariations + live branchAnchorPly, then
  // call getVariationAtAnchor (which merges saved + live) for each.
  const variationsByAnchorPlyFromSaved = useMemo(() => {
    const anchors = new Set<number>();
    Object.keys(savedVariations).forEach((key) => {
      const match = key.match(/^fullgame:(\d+)$/);
      if (match?.[1]) anchors.add(Number(match[1]));
    });
    if (branchAnchorPly !== null) anchors.add(branchAnchorPly);
    const next: Record<number, ReturnType<typeof getVariationAtAnchor>> = {};
    [...anchors].sort((a, b) => a - b).forEach((ply) => {
      const lines = getVariationAtAnchor(ply);
      if (lines.length > 0) next[ply] = lines;
    });
    return next;
  }, [branchAnchorPly, getVariationAtAnchor, savedVariations]);

  // Merge with user trial (divergence-anchored), same as before.
  const variationsByAnchorPly = useMemo(() => {
    const result = { ...variationsByAnchorPlyFromSaved };
    if (!userRevealLine?.moves.length || !moment) return result;

    const userMoves = userRevealLine.moves;
    const divergenceOffset = findVariantLineDivergenceOffset(
      set.fullGameMoves,
      moment.ply,
      userMoves,
      true,
    );
    if (divergenceOffset < 0) return result;

    const anchorPly = moment.ply + divergenceOffset;
    const divergingMoves = userMoves.slice(divergenceOffset);
    if (!divergingMoves.length) return result;

    const userTrialCursor =
      branchLineId === userRevealLineId
        ? Math.max(0, branchCursor - divergenceOffset)
        : divergingMoves.length;

    const userTrialEntry = {
      anchor: { section: "fullgame" as const, ply: anchorPly },
      id: userRevealLineId,
      moves: divergingMoves,
      cursor: userTrialCursor,
      kind: "user_trial" as const,
      label: "Your line",
    };

    // Prepend the user trial so it appears first at its anchor ply.
    const existing = result[anchorPly] ?? [];
    const withoutDuplicate = existing.filter((line) => line.id !== userRevealLineId);
    result[anchorPly] = [userTrialEntry, ...withoutDuplicate];
    return result;
  }, [
    branchCursor,
    branchLineId,
    moment,
    set.fullGameMoves,
    userRevealLine,
    userRevealLineId,
    variationsByAnchorPlyFromSaved,
  ]);

  if (complete) {
    const performanceScores =
      config.scoring.mode === "trend"
        ? reviews.map((entry) => entry.userTrend?.score ?? 0)
        : config.scoring.mode === "accuracy"
          ? reviews.map((entry) => entry.userAccuracy ?? 0)
          : [];
    const averagePerformance =
      performanceScores.reduce((sum, score) => sum + score, 0) / Math.max(1, reviews.length);
    const earnedStars =
      config.scoring.mode === "accuracy" ? computeLessonStarsFromAccuracy(averagePerformance) : 0;
    const scoringUnavailable =
      config.scoring.mode === "unscored" ? config.scoring.notice : null;
    return (
      <LessonCompleteCelebration
        lessonTitle={set.title}
        accuracy={averagePerformance}
        earnedStars={earnedStars}
        bestStars={earnedStars}
        sessionKind="rating_sparring"
        modeLabel={`${config.label} Rating Sparring`}
        footerNote={scoringUnavailable ? undefined : `${config.label} progress remains separate from Standard Rating Sparring.`}
        onContinue={onExit}
        sparringPointsEarned={scoringUnavailable ? null : outplayedCount}
        sparringCurrentScore={scoringUnavailable ? null : progress.outplayed}
        sparringGoal={scoringUnavailable ? null : resolveRatingSparringGoal(progress.outplayed)}
        scoreLabel={config.scoring.mode === "trend" ? "Performance score" : "Accuracy"}
        scoreUnavailableText={scoringUnavailable ?? undefined}
        showScore={!scoringUnavailable}
        showStars={config.scoring.mode === "accuracy"}
      />
    );
  }

  const playerName = trainSide === "white" ? set.metadata.white : set.metadata.black;
  const opponentName = trainSide === "white" ? set.metadata.black : set.metadata.white;
  const playPromptSegments: QuickPlayPromptSegment[] = [
    { text: "You are in " },
    { text: playerName, tone: "player" },
    { text: "'s shoes against " },
    { text: opponentName, tone: "opponent" },
    { text: `. It's move ${parseFenMoveNumber(moment?.fen ?? "")}. How do you continue?` },
  ];
  const moveRows = buildVariantMoveRows(trainSide, lineMoves, REQUIRED_USER_MOVES);
  const referenceAvailable = review?.originalAccuracy !== null && review?.originalAccuracy !== undefined;
  const trendPolicy = config.scoring.mode === "trend" ? config.scoring.policy : null;
  const trendScoring = trendPolicy !== null;
  const scoringUnavailable =
    config.scoring.mode === "unscored" ? config.scoring.notice : null;
  const trendReferenceAvailable = review?.originalTrend !== null && review?.originalTrend !== undefined;
  const displayedAnalysisResult =
    analysisResultFenRef.current === revealFen ? analysisResult : null;
  const displayedAnalysisBestMoveSan =
    analysisBestMoveSanFenRef.current === revealFen ? analysisBestMoveSan : null;
  const comparisonVerdict =
    trendScoring && review?.userTrend && review.originalTrend
      ? review.outplayedOriginal
        ? "better"
        : review.originalTrend.score >= review.userTrend.score + trendPolicy.outplayMargin
          ? "worse"
          : "similar"
      : referenceAvailable && review?.userAccuracy !== null && review?.userAccuracy !== undefined
      ? review.userAccuracy > (review.originalAccuracy ?? 0)
        ? "better"
        : (review.originalAccuracy ?? 0) - review.userAccuracy > 5
          ? "worse"
          : "similar"
      : review?.outplayedOriginal
        ? "better"
        : "similar";
  const summaryCardClass =
    comparisonVerdict === "better"
      ? "border-club-300/35 bg-club-500/15"
      : comparisonVerdict === "worse"
        ? "border-red-300/35 bg-red-500/15"
        : "border-club-300/35 bg-club-500/12";
  const analysisLines =
    !revealPositionTerminal && displayedAnalysisResult && displayedAnalysisBestMoveSan
      ? [
          {
            multipv: 1,
            evalText: formatEval(displayedAnalysisResult, revealFen),
            pvText: displayedAnalysisBestMoveSan,
          },
        ]
      : [];
  const analysisTargetDepth = analysisTargetDepthByFen[revealFen] ?? config.reviewAnalysisDepth;
  const annotationsByPly =
    moment && userRevealLine
      ? buildVariantExactGameMoveAnnotations({
          fullGameMoves: set.fullGameMoves,
          lineMoves: userRevealLine.moves,
          startPly: moment.ply,
          trainSide,
        })
      : new Map<number, string>();
  const canGoDeeperNow =
    !revealPositionTerminal &&
    !analysisLoading &&
    displayedAnalysisResult !== null &&
    displayedAnalysisResult.depthReached >= analysisTargetDepth &&
    displayedAnalysisResult.depthReached < VARIANT_ANALYSIS_MAX_DEPTH &&
    analysisTargetDepth < VARIANT_ANALYSIS_MAX_DEPTH;
  const highlightStartPly = Math.min(moment.ply + 1, set.fullGameMoves.length);
  const highlightEndPly = Math.min(
    moment.ply + Math.max(1, review?.originalMoves.length ?? 0),
    set.fullGameMoves.length,
  );
  const hasAnswerSegment = highlightEndPly >= highlightStartPly;

  const playContent = (
    <QuickPlayPlayPanel
      playPromptSegments={playPromptSegments}
      showPreparingReview={status === "scoring"}
      preparingReviewText="Comparing your line with the original game..."
      enginePendingMove={status === "replying" || status === "loading"}
      stockfishThinkingText={message}
      movesText="Moves"
      moveRows={moveRows}
      allowEarlyStop
      onEndLineEarly={() => {
        setLineEndedByUser(true);
        void finalizeLine();
      }}
      endLineEarlyDisabled={userMoveCount > 0 || status !== "playing"}
      finishNowText="Finish now"
      onReset={resetMoment}
      resetDisabled={resetsRemaining <= 0 || status === "replying" || status === "scoring"}
      resetPositionText="reset position"
      resetsRemaining={resetsRemaining}
      statusMessage={status === "error" ? message : null}
      statusTone={status === "error" ? "error" : "info"}
    />
  );

  const summaryContent = (
    <QuickPlaySummaryPanel
      summaryEndedEarly={lineEndedByUser && !lineTerminal}
      noUserMovesSummary={userMoveCount === 0}
      partialAttemptText="Partial attempt: finished early"
      summaryTitle="Line reviewed"
      summarySubtitle="Play at least one move to compare a line."
      comparisonCardClass={summaryCardClass}
      didYouPlayBetterText={
        scoringUnavailable
          ? "Atomic line review"
          : trendScoring
            ? "How did the position hold?"
            : "Did you play better?"
      }
      comparisonHeadline={
        scoringUnavailable
          ? "Score currently unavailable"
          : trendScoring && review?.userTrend && review.originalTrend
          ? review.outplayedOriginal
            ? "Your line held up better"
            : comparisonVerdict === "worse"
              ? "The original line held up better"
              : review.userTrend.score === review.originalTrend.score
                ? "Dead even"
                : "Too close to call"
          : review?.outplayedOriginal
          ? "You played better than the original game"
          : comparisonVerdict === "worse"
            ? "The original game did better"
            : referenceAvailable
              ? "You played a similar line"
              : "Your line is ready"
      }
      showAccuracyBoxes={!trendScoring && !scoringUnavailable && userMoveCount > 0}
      yourPerspectiveLabel="Your line"
      userAccuracyLabel={formatAccuracy(review?.userAccuracy ?? null)}
      masterDisplayName={playerName}
      masterAccuracyLabel={formatAccuracy(review?.originalAccuracy ?? null)}
      comparisonMetrics={
        scoringUnavailable ? (
          <div className="mb-3 rounded-xl border border-club-300/20 bg-club-500/10 px-3 py-3 text-sm leading-6 text-club-50/85">
            {scoringUnavailable}
          </div>
        ) : trendScoring && review?.userTrend && review.originalTrend ? (
          <div className="mb-3 min-w-0 rounded-xl border border-white/15 bg-black/20 p-3">
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <TrendPerformanceCard label="Your line" revealStage={trendRevealStage} trend={review.userTrend} />
              <TrendPerformanceCard label="Original" revealStage={trendRevealStage} trend={review.originalTrend} />
            </div>

            <div className={`mt-3 rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2 text-center text-[11px] font-medium text-white/72 transition duration-500 ${
              trendRevealStage >= 3 ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
            }`}>
              {review.userTrend.score === review.originalTrend.score
                ? "The performances finished level."
                : review.userTrend.score > review.originalTrend.score
                  ? `You led by ${review.userTrend.score - review.originalTrend.score}.`
                  : `The original led by ${review.originalTrend.score - review.userTrend.score}.`}
            </div>

            <div className={`mt-3 grid min-w-0 grid-cols-2 gap-2 transition duration-500 ${
              trendRevealStage >= 3 ? "opacity-100" : "opacity-30"
            }`}>
              {[
                { label: "Your line", trend: review.userTrend },
                { label: "Original", trend: review.originalTrend },
              ].map(({ label, trend }) => (
                <div key={label} className="min-w-0 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
                  <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-white/50">
                    {label}
                  </div>
                  <div className="mt-1.5 space-y-1 text-[11px] leading-4 text-white/78">
                    {buildTrendHighlights(trend).map((highlight) => (
                      <div key={highlight}>{highlight}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

          </div>
        ) : undefined
      }
      comparisonDetail={
        scoringUnavailable
          ? "Your line and the original game are still available for review with Fairy Stockfish."
          : trendScoring && review?.userTrend && review.originalTrend
          ? ""
          : `${
          referenceAvailable
            ? "Both complete lines were scored with the same Fairy Stockfish settings."
            : "The original reference could not be fully analyzed. You can still inspect your position."
        }`
      }
      masterReferenceStatusClass={
        (scoringUnavailable || (trendScoring ? trendReferenceAvailable : referenceAvailable))
          ? "border-club-300/25 bg-club-500/10 text-club-100"
          : "border-amber-300/25 bg-amber-500/10 text-amber-100"
      }
      masterReferenceStatusLine={
        trendScoring
          ? ""
          : scoringUnavailable
          ? "Original line available"
          : referenceAvailable
            ? "Original line analyzed"
            : "Original reference unavailable"
      }
      showSummaryScoreGuide={showSummaryScoreGuide}
      onToggleSummaryScoreGuide={() => setShowSummaryScoreGuide((current) => !current)}
      summaryScoreGuideToggle={scoringUnavailable ? "Why no score?" : "How scoring works"}
      summaryScoreGuideTitle={
        scoringUnavailable ? `${config.label} scoring status` : `${config.label} line scoring`
      }
      summaryUserScoreGuide="Your decisions are evaluated from the side you selected."
      summaryMasterScoreGuide="The historical continuation uses the same engine settings."
      scoreGuideContent={
        scoringUnavailable ? (
          <div className="mt-3 space-y-2 text-xs leading-5 text-white/70">
            <p>Atomic positions can change from a small advantage to a forced mate very quickly.</p>
            <p>Our current fast engine searches are useful for analysis, but not reliable enough for a fair score.</p>
            <p>You can still compare the lines, inspect Fairy Stockfish&apos;s move, and deepen the analysis.</p>
          </div>
        ) : trendScoring ? (
          <div className="mt-3 space-y-2 text-xs leading-5 text-white/70">
            <p>Your first 80 points ask one simple question: did you keep the position under control?</p>
            <p>Holding or improving the practical position earns full handling points. Confirmed drops lose handling points.</p>
            <p>The final 20 points are a small quality bonus for strong evidence such as matching Fairy Stockfish, improving the position, or preserving pressure.</p>
            <p>If you still force the win, we do not call it missed. A win handed back by Fairy Stockfish receives less credit than one you created.</p>
            <p>Large evaluation numbers are treated loosely. Staying clearly ahead matters much more than whether the number changed from +20 to +14.</p>
            <p>Beat the original line&apos;s performance to earn a Sparring point.</p>
          </div>
        ) : undefined
      }
      exploreMasterText={`Explore the resulting ${config.label} position with Fairy Stockfish.`}
      onContinue={enterReveal}
      continueDisabled={false}
      continueText="Continue"
      calculatingText="Calculating"
    />
  );

  const revealControls = {
    onFirst: handleRevealFirst,
    canFirst: branchMode ? branchCursor > 0 : (fullGameCursor ?? 0) > 0,
    firstText: "First",
    onPrev: handleRevealPrevious,
    canPrev: branchMode ? branchCursor > 0 : (fullGameCursor ?? 0) > 0,
    prevText: "Previous",
    onNext: handleRevealNext,
    canNext: branchMode
      ? branchCursor < (activeBranch?.replay.moves.length ?? 0)
      : (fullGameCursor ?? 0) < set.fullGameFens.length - 1,
    nextText: "Next",
    onLast: handleRevealLast,
    canLast: branchMode
      ? branchCursor < (activeBranch?.replay.moves.length ?? 0)
      : (fullGameCursor ?? 0) < set.fullGameFens.length - 1,
    lastText: "Last",
    onNextPosition: nextPosition,
    nextPuzzleText: momentIndex + 1 < set.moments.length ? "next puzzle" : "finish set",
  };

  const revealContent = (
    <QuickPlayRevealPanel
      exploreMasterText={`Explore the resulting ${config.label} position with Fairy Stockfish.`}
      analysisLens="stockfish"
      onToggleAnalysisLens={() => undefined}
      analysisLensToggleText="F"
      analysisLensToggleTitle="Fairy Stockfish"
      showAnalysisLensToggle={false}
      analysisEnabled={analysisEnabled}
      onToggleAnalysis={() => setAnalysisEnabled((current) => !current)}
      analysisToggleTitle={analysisEnabled ? "Hide analysis" : "Show analysis"}
      analysisIsLoading={analysisLoading}
      stockfishLoadingText="Fairy Stockfish is analyzing"
      analysisEvalText={
        revealPositionTerminal ? "-" : formatEval(displayedAnalysisResult, revealFen)
      }
      analysisDepthLabel={
        !revealPositionTerminal && displayedAnalysisResult
          ? `d${displayedAnalysisResult.depthReached}`
          : null
      }
      canGoDeeperNow={canGoDeeperNow}
      onGoDeeper={() =>
        setAnalysisTargetDepthByFen((current) => ({
          ...current,
          [revealFen]: Math.min(
            VARIANT_ANALYSIS_MAX_DEPTH,
            Math.max(
              analysisTargetDepth,
              displayedAnalysisResult?.depthReached ?? analysisTargetDepth,
            ) +
              VARIANT_ANALYSIS_DEEPEN_STEP,
          ),
        }))
      }
      goDeeperTitle={`Increase target ${config.label} analysis depth by 1`}
      goDeeperAria={`Increase target ${config.label} analysis depth by 1`}
      analysisDisplayLines={analysisLines}
      analysisLineCount={1}
      analysisShowLineText
      branchMode={branchMode}
      onReturnToGameLine={() => openMainlinePly(activeBranch?.anchorPly ?? moment.ply)}
      returnToOriginalGameText="Return to original game"
      fullGameError={null}
      revealContextLoading={false}
      hasFullGameRows={set.fullGameMoves.length > 0}
      loadingShortText="Loading"
      fullGameUnavailableText="Full game unavailable."
      engineLabel="Fairy Stockfish"
      networkLabel="NNUE"
      preserveEvalWhileLoading
    >
      <QuickPlayRevealNotation
        revealNotationRef={revealNotationRef}
        firstHighlightedMoveRef={firstHighlightedMoveRef}
        mainlineMoves={set.fullGameMoves}
        variationsByAnchorPly={variationsByAnchorPly}
        annotationsByPly={annotationsByPly}
        branchMode={branchMode}
        branchAnchor={
          branchMode && branchAnchorPly !== null
            ? { section: "fullgame", ply: branchAnchorPly }
            : null
        }
        branchLineId={branchMode ? branchLineId : null}
        branchCursor={branchCursor}
        fullGameCursor={fullGameCursor}
        hasAnswerSegment={hasAnswerSegment}
        highlightStartPly={highlightStartPly}
        highlightEndPly={highlightEndPly}
        yourLineText="Your line"
        stepText="Step"
        targetLineEndsHereText="Your target line ends here. You can explore the rest of the game."
        onDeleteBranchLine={({ anchor, lineId }) => {
          if (lineId === userRevealLineId) return;
          const deletingKey = variantAnchorKey(anchor.ply);
          setSavedVariations((prev) => {
            const group = prev[deletingKey];
            if (!group) return prev;
            const remaining = group.lines.filter((line) => line.id !== lineId);
            const next = { ...prev };
            if (remaining.length === 0) {
              delete next[deletingKey];
            } else {
              next[deletingKey] = { ...group, lines: remaining };
            }
            return next;
          });
          if (branchLineId === lineId) openMainlinePly(anchor.ply);
        }}
        onOpenVariationMove={(anchor, lineId, step) =>
          openVariationStep(anchor.ply, lineId, step, { playSound: true })
        }
        getUserTrialMoveQualityClass={() => ""}
        onFullGameJump={(ply) => openMainlinePly(ply, { playSound: true })}
      />
      <QuickPlayRevealControls {...revealControls} />
    </QuickPlayRevealPanel>
  );

  const developmentRules =
    process.env.NODE_ENV === "development" ? runtime.rules() : null;
  const developmentLegalMoves =
    developmentRules && status === "playing" ? developmentRules.legalMoves() : [];
  const developmentLegalMove = developmentLegalMoves[0]?.uci ?? "";
  const developmentRevealLegalMove =
    process.env.NODE_ENV === "development" && phase === "reveal"
      ? revealLegalMoves[0]?.uci ?? ""
      : "";
  const developmentRevealLegalMoves =
    process.env.NODE_ENV === "development" && phase === "reveal"
      ? revealLegalMoves.map((move) => move.uci).join(",")
      : "";
  const developmentRevealMainlineMove =
    process.env.NODE_ENV === "development" && phase === "reveal" && !branchMode
      ? set.fullGameMoves[fullGameCursor ?? -1]?.uci ?? ""
      : "";
  const developmentRevealBranchNextMove =
    process.env.NODE_ENV === "development" && phase === "reveal" && branchMode
      ? branchMovesRef.current[branchCursor]?.uci ?? ""
      : "";
  const developmentRevealUserLineMove = (() => {
    if (
      process.env.NODE_ENV !== "development" ||
      phase !== "reveal" ||
      branchMode ||
      !moment ||
      !userRevealLine
    ) {
      return "";
    }
    const divergenceOffset = findVariantLineDivergenceOffset(
      set.fullGameMoves,
      moment.ply,
      userRevealLine.moves,
      true,
    );
    return fullGameCursor === moment.ply + divergenceOffset
      ? userRevealLine.moves[divergenceOffset]?.uci ?? ""
      : "";
  })();
  const activePocketSide =
    phase === "reveal"
      ? revealRulesRef.current?.sideToMove() ?? trainSide
      : runtime.rules()?.sideToMove() ?? trainSide;
  const pocketProps = {
    legalDrops,
    onDragRole: (role: VariantPocketRole, event: ReactPointerEvent<HTMLButtonElement>) => {
      const piece: ChessgroundPiece = { color: activePocketSide, role };
      cgRef.current?.dragNewPiece(piece, event.nativeEvent, true);
    },
    onSelectRole: setSelectedPocketRole,
    orientation: boardOrientation,
    pockets,
    selectedRole: selectedPocketRole,
    sideToMove: activePocketSide,
  };

  return (
    <DecisionTrainingSessionView
      header={{
        onLeave: () => {
          if (phase === "reveal" && momentIndex + 1 === set.moments.length) completeSession();
          onExit();
        },
        puzzleLabel: `Puzzle ${Math.min(momentIndex + 1, set.moments.length)} / ${set.moments.length}`,
        showDailyReset: false,
        dailyResetInText: "",
        dailySetCountdown: "",
        totalPositions: set.moments.length,
        currentIndex: momentIndex,
        sparringPointsLabel: scoringUnavailable ? null : "Sparring",
        sparringPointsValue: scoringUnavailable ? null : outplayedCount,
      }}
      boardStage={{
        boardShellRef,
        boardRef,
        revealBranchMode: branchMode,
        ephemeralNotice,
        boardShellStyle,
        revealMode: phase === "reveal",
        analysisEnabled,
        analysisBarValue: 50,
        checkmateEvalBarWhitePercent: null,
        targetLineShineActive: false,
        showResizeHandle,
        isResizing,
        onResizeHandlePointerDown,
        boardAccessory: config.capabilities.pockets ? <CrazyhousePocketRail {...pocketProps} /> : null,
        mobileBoardAccessory: config.capabilities.pockets ? <CrazyhousePocketRow {...pocketProps} position="top" /> : null,
        mobileBoardAccessoryAfter: config.capabilities.pockets ? <CrazyhousePocketRow {...pocketProps} position="bottom" /> : null,
      }}
      boardToolbar={{
        boardLegendEntries,
        revealMode: phase === "reveal",
        showSaveControls: false,
        saveMenuRef,
        saveMenuPanelRef,
        saveSnapshotPending: false,
        onSaveRevealToAnalysis: () => undefined,
        saveScope: "position",
        onToggleSaveMenu: () => undefined,
        saveMenuOpen: false,
        saveMenuPosition: null,
        onSelectSaveScope: () => undefined,
        savingText: "saving",
        savePositionShortText: "save",
        saveFullGameShortText: "save",
        saveStartPositionText: "save: start from position",
        saveFullGameText: "save: full game",
        openSaveOptionsText: "open save options",
        saveOptionStartPositionText: "save start position",
        saveOptionFullGameText: "save full game",
        onFlipBoard: () => setBoardFlipped((current) => !current),
        boardFlipped,
        normalBoardText: "normal board",
        flipBoardText: "flip board",
      }}
      phase={phase}
      playContent={playContent}
      summaryContent={summaryContent}
      revealContent={revealContent}
      sidePanelRef={sidePanelRef}
      mobileRevealControls={phase === "reveal" ? revealControls : null}
      afterWorkspace={
        process.env.NODE_ENV === "development" ? (
          <span
            className="sr-only"
            data-atomic-session-legal-move={developmentLegalMove}
            data-atomic-session-legal-move-count={developmentLegalMoves.length}
            data-atomic-session-fen={developmentRules?.fen() ?? ""}
            data-atomic-session-game-over={developmentRules?.isGameOver() ? "true" : "false"}
            data-atomic-session-side-to-move={developmentRules?.sideToMove() ?? ""}
            data-atomic-session-status={status}
            data-atomic-session-user-moves={userMoveCount}
            data-variant-session-phase={phase}
            data-atomic-reveal-legal-move={developmentRevealLegalMove}
            data-atomic-reveal-legal-moves={developmentRevealLegalMoves}
            data-atomic-reveal-mainline-move={developmentRevealMainlineMove}
            data-atomic-reveal-branch-next-move={developmentRevealBranchNextMove}
            data-atomic-reveal-user-line-move={developmentRevealUserLineMove}
            data-variant-analysis-best-move={displayedAnalysisResult?.bestMoveUci ?? ""}
            data-atomic-reveal-branch={branchMode ? "true" : "false"}
            data-atomic-reveal-branch-line-id={branchLineId ?? ""}
          >
            Variant session diagnostics
          </span>
        ) : null
      }
    />
  );
}
