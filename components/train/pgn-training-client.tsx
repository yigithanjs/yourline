"use client";

import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { Chess, type Move } from "chess.js";
import {
  Chessground,
  type ChessgroundApi,
  type ChessgroundConfig,
  type ChessgroundKey as Key,
} from "@/components/chessboard/chessground-runtime";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CloudDownload,
  ExternalLink,
  FolderOpen,
  GitBranch,
  Layers,
  RotateCcw,
  Search,
  Swords,
  Target,
  Trash2,
  Upload,
  Undo2,
  User,
} from "lucide-react";

import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import {
  TraditionalGtmSession,
  type GuessTheMoveMode,
} from "@/components/train/traditional-gtm-client";
import { readBrowserSessionUser } from "@/lib/browser-auth-session";
import { useChessgroundLayoutSync } from "@/lib/chessground-layout-sync";
import { chessBoardLayout } from "@/lib/chess-board-layout";
import { toDests } from "@/lib/chess-engine-helpers";
import {
  parseGuessTheMovePgn,
  getGuessTheMoveTargetMoves,
  type GuessTheMoveCandidateGame,
} from "@/lib/guess-the-move";
import {
  buildPgnTrainingCandidates,
  buildPgnTrainingFallbackCandidatePool,
  buildPgnTrainingTitle,
  candidateToPositionRow,
  isBalancedTrainingEval,
  parsePgnTrainingGame,
  selectPgnTrainingDetectionCandidates,
  selectPgnTrainingFallbackCandidates,
  PGN_TRAINING_DETECTION_DEPTH,
  PGN_TRAINING_DETECTION_MOVETIME_MS,
  PGN_TRAINING_MAX_DETECTION_CANDIDATES,
  PGN_TRAINING_TARGET_POSITIONS,
  type PgnTrainingCandidate,
  type PgnTrainingPhaseFilter,
  type PgnTrainingSide,
} from "@/lib/pgn-training";
import {
  deletePgnTrainingSet,
  listRecentPgnTrainingSets,
  savePgnTrainingSet,
  type PgnTrainingStoredSet,
} from "@/lib/pgn-training-storage";
import { useQuickPlayStockfish } from "@/lib/quick-play-stockfish";

// ─── Types ───────────────────────────────────────────────────────────────────

type SourceMode = "lichess" | "pgn" | "board";
type TrainingMode = "your-line" | "find-the-move";
type SetupStep = 1 | 2 | 3;

type LinkedLichessAccount = {
  lichess_id: string;
  username: string;
  profile_url: string | null;
  connected_at: string | null;
};

type LichessRecentGame = {
  id: string;
  pgn: string;
  event: string | null;
  site: string | null;
  date: string | null;
  white: string;
  black: string;
  whiteRating: number | null;
  blackRating: number | null;
  result: string | null;
  opening: string | null;
  eco: string | null;
  timeControl: string | null;
};

type GenerationProgress = {
  status: "idle" | "running" | "ready" | "error";
  checked: number;
  total: number;
  accepted: number;
  message: string | null;
};

type CheckedCandidate = {
  candidate: PgnTrainingCandidate;
  scoreCp: number | null;
  mateIn: number | null;
};

type SelectedTrainingCandidate = {
  candidate: PgnTrainingCandidate;
  scoreCp: number | null;
  source: "balanced" | "fallback";
};

// ─── Constants ───────────────────────────────────────────────────────────────

const INITIAL_PGN = "";
const TRAINING_PHASES: Array<{ value: PgnTrainingPhaseFilter; label: string }> = [
  { value: "any", label: "Any phase" },
  { value: "opening", label: "Opening" },
  { value: "middlegame", label: "Middlegame" },
  { value: "endgame", label: "Endgame" },
];
const TRAINING_MOMENT_COUNT_LABEL = String(PGN_TRAINING_TARGET_POSITIONS);

// ─── Helper functions ─────────────────────────────────────────────────────────

function createTrainingSetId(): string {
  return `pgn-set-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createInitialProgress(): GenerationProgress {
  return { status: "idle", checked: 0, total: 0, accepted: 0, message: null };
}

function moveToLabel(move: Move): string {
  const fullMove = move.before.split(" ")[5] ?? "?";
  const prefix = move.color === "w" ? `${fullMove}.` : `${fullMove}...`;
  return `${prefix} ${move.san}`;
}

function buildManualPgn(chess: Chess): string {
  const clone = new Chess();
  clone.loadPgn(chess.pgn());
  clone.header("Event", "Board Line");
  clone.header("White", "White");
  clone.header("Black", "Black");
  clone.header("Result", "*");
  return clone.pgn();
}

function resolveTrainingSideFromPgn(pgn: string, username: string): PgnTrainingSide | null {
  const normalizedUsername = username.trim().toLowerCase();
  if (!normalizedUsername) return null;
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return null;
  }
  const headers = chess.getHeaders();
  const white = headers.White?.trim().toLowerCase();
  const black = headers.Black?.trim().toLowerCase();
  if (white === normalizedUsername) return "white";
  if (black === normalizedUsername) return "black";
  return null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isNullableNumber(value: unknown): value is number | null {
  return (typeof value === "number" && Number.isFinite(value)) || value === null;
}

function isLichessRecentGame(value: unknown): value is LichessRecentGame {
  if (typeof value !== "object" || value === null) return false;
  const game = value as Record<string, unknown>;
  return (
    typeof game.id === "string" &&
    typeof game.pgn === "string" &&
    isNullableString(game.event) &&
    isNullableString(game.site) &&
    isNullableString(game.date) &&
    typeof game.white === "string" &&
    typeof game.black === "string" &&
    isNullableNumber(game.whiteRating) &&
    isNullableNumber(game.blackRating) &&
    isNullableString(game.result) &&
    isNullableString(game.opening) &&
    isNullableString(game.eco) &&
    isNullableString(game.timeControl)
  );
}

function isLinkedLichessAccount(value: unknown): value is LinkedLichessAccount {
  if (typeof value !== "object" || value === null) return false;
  const account = value as Record<string, unknown>;
  return (
    typeof account.lichess_id === "string" &&
    typeof account.username === "string" &&
    isNullableString(account.profile_url) &&
    isNullableString(account.connected_at)
  );
}

function formatGameDate(date: string | null): string {
  if (!date) return "Unknown date";
  return date.replaceAll(".", "-");
}

function formatTimeControl(timeControl: string | null): string {
  if (!timeControl || timeControl === "-") return "?";
  const [baseSecondsRaw, incrementRaw] = timeControl.split("+");
  const baseSeconds = Number(baseSecondsRaw);
  const increment = Number(incrementRaw ?? 0);
  if (!Number.isFinite(baseSeconds)) return timeControl;
  const minutes = baseSeconds / 60;
  const base = Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
  return `${base}+${Number.isFinite(increment) ? increment : 0}`;
}

function phaseFilterLabel(phase: PgnTrainingPhaseFilter): string {
  return TRAINING_PHASES.find((item) => item.value === phase)?.label ?? "Any phase";
}

function resultColor(result: string | null, side: "white" | "black"): string {
  if (!result) return "text-white/40";
  if (result === "1/2-1/2") return "text-amber-300/80";
  const won = (result === "1-0" && side === "white") || (result === "0-1" && side === "black");
  return won ? "text-emerald-400" : "text-rose-400/80";
}

function resultLabel(result: string | null): string {
  if (!result) return "?";
  if (result === "1-0") return "1-0";
  if (result === "0-1") return "0-1";
  if (result === "1/2-1/2") return "½-½";
  return result;
}

// ─── ManualBoardBuilder ───────────────────────────────────────────────────────

function trainingModeLabel(mode: TrainingMode): string {
  return mode === "your-line" ? "Your Line" : "Find the Move";
}

function sourceModeLabel(mode: SourceMode): string {
  if (mode === "lichess") return "Lichess";
  if (mode === "pgn") return "PGN";
  return "Board";
}

function getUserSideForGame(game: LichessRecentGame, username: string): "white" | "black" | null {
  const normalizedUsername = username.trim().toLowerCase();
  if (!normalizedUsername) return null;
  if (game.white.trim().toLowerCase() === normalizedUsername) return "white";
  if (game.black.trim().toLowerCase() === normalizedUsername) return "black";
  return null;
}

function userResultWord(result: string | null, side: "white" | "black" | null): string {
  if (!result || !side) return "game";
  if (result === "1/2-1/2") return "draw";
  const won = (result === "1-0" && side === "white") || (result === "0-1" && side === "black");
  return won ? "win" : "loss";
}

function gameReviewLabel(game: LichessRecentGame, username: string): string {
  const userSide = getUserSideForGame(game, username);
  const resultWord = userResultWord(game.result, userSide);
  if (!userSide) return "Review this Lichess game";
  return `Review your ${resultWord} as ${userSide === "white" ? "White" : "Black"}`;
}

function ManualBoardBuilder({
  disabled,
  onUseLine,
}: {
  disabled: boolean;
  onUseLine: (pgn: string) => void;
}) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const cgRef = useRef<ChessgroundApi | null>(null);
  const chessRef = useRef(new Chess());
  const handleAfterRef = useRef<(orig: Key, dest: Key) => void>(() => undefined);
  const [fen, setFen] = useState(chessRef.current.fen());
  const [history, setHistory] = useState<Move[]>([]);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  useChessgroundLayoutSync({ boardRef, cgRef });

  const syncBoard = useCallback(() => {
    const chess = chessRef.current;
    const turnColor = chess.turn() === "w" ? "white" : "black";
    const last = history[history.length - 1];
    cgRef.current?.set({
      fen: chess.fen(),
      orientation,
      turnColor,
      movable: {
        free: false,
        color: disabled || chess.isGameOver() ? undefined : turnColor,
        dests: disabled || chess.isGameOver() ? new Map() : toDests(chess),
        showDests: !disabled,
        events: { after: (orig, dest) => handleAfterRef.current(orig, dest) },
      },
      premovable: { enabled: false },
      draggable: { enabled: !disabled && !chess.isGameOver(), distance: 3, autoDistance: true, showGhost: true },
      selectable: { enabled: !disabled && !chess.isGameOver() },
      lastMove: last ? ([last.from as Key, last.to as Key] as [Key, Key]) : undefined,
    });
  }, [disabled, history, orientation]);

  const commitChessState = useCallback(() => {
    const nextHistory = chessRef.current.history({ verbose: true }) as Move[];
    startTransition(() => {
      setHistory(nextHistory);
      setFen(chessRef.current.fen());
    });
  }, []);

  const handleAfter = useCallback(
    (orig: Key, dest: Key) => {
      if (disabled) return;
      const chess = chessRef.current;
      const move = chess.move({ from: orig, to: dest, promotion: "q" });
      if (!move) { syncBoard(); return; }
      commitChessState();
    },
    [commitChessState, disabled, syncBoard],
  );

  useEffect(() => { handleAfterRef.current = handleAfter; }, [handleAfter]);

  useEffect(() => {
    if (!boardRef.current || cgRef.current) return;
    const chess = chessRef.current;
    const config: ChessgroundConfig = {
      fen: chess.fen(),
      orientation,
      coordinates: true,
      turnColor: "white",
      blockTouchScroll: true,
      trustAllEvents: false,
      highlight: { lastMove: true, check: true },
      movable: {
        free: false,
        color: "white",
        dests: toDests(chess),
        showDests: true,
        events: { after: (orig, dest) => handleAfterRef.current(orig, dest) },
      },
      premovable: { enabled: false },
      draggable: { enabled: true, distance: 3, autoDistance: true, showGhost: true },
      selectable: { enabled: true },
    };
    cgRef.current = Chessground(boardRef.current, config);
    return () => { cgRef.current?.destroy(); cgRef.current = null; };
  }, [orientation]);

  useEffect(() => { syncBoard(); }, [fen, syncBoard]);

  const resetBoard = useCallback(() => {
    chessRef.current = new Chess();
    commitChessState();
  }, [commitChessState]);

  const undoMove = useCallback(() => {
    chessRef.current.undo();
    commitChessState();
  }, [commitChessState]);

  const useLine = useCallback(() => {
    onUseLine(buildManualPgn(chessRef.current));
  }, [onUseLine]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(260px,0.7fr)]">
      <div className={`${chessBoardLayout.boardCard} ${chessBoardLayout.mobileEdgeToEdgeBoardCard}`}>
        <div className={`${chessBoardLayout.boardShell} mx-auto max-w-[520px]`}>
          <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/10 bg-[#111111]">
            <div ref={boardRef} className="h-full w-full" />
          </div>
        </div>
      </div>
      <div className="rounded-2xl border border-[#2d5f75]/45 bg-[#041823] p-5 shadow-sm">
        <p className="text-sm font-black text-emerald-50">Build from board</p>
        <p className="mt-1 text-xs font-medium text-emerald-50/55">
          Play a line, then generate training moments from it.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setOrientation((current) => (current === "white" ? "black" : "white"))}
            className="rounded-lg border border-emerald-300/25 bg-emerald-50/10 px-3 py-1.5 text-xs font-bold text-emerald-50 hover:bg-emerald-50/15"
          >
            Flip
          </button>
          <button
            type="button"
            onClick={undoMove}
            disabled={disabled || history.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/25 bg-emerald-50/10 px-3 py-1.5 text-xs font-bold text-emerald-50 hover:bg-emerald-50/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 size={13} />
            Undo
          </button>
          <button
            type="button"
            onClick={resetBoard}
            disabled={disabled || history.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/25 bg-emerald-50/10 px-3 py-1.5 text-xs font-bold text-emerald-50 hover:bg-emerald-50/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw size={13} />
            Reset
          </button>
        </div>
        <div className="mt-3 max-h-40 overflow-y-auto rounded-xl border border-[#2d5f75]/40 bg-[#061f2e] p-3 text-xs text-emerald-50/75">
          {history.length === 0 ? (
            <p className="text-emerald-50/35">No moves yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {history.map((move, index) => (
                <span key={`${move.from}-${move.to}-${index}`} className="rounded-md bg-emerald-300/12 px-2 py-1 font-semibold text-emerald-50">
                  {moveToLabel(move)}
                </span>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={useLine}
          disabled={disabled || history.length < 20}
          className="mt-4 w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-black text-white shadow-[0_4px_0_rgba(4,120,87,0.35)] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none"
        >
          Create training from this line
        </button>
        <p className="mt-2 text-[11px] font-medium text-emerald-50/40">
          Need at least 20 moves to find {TRAINING_MOMENT_COUNT_LABEL} spaced moments.
        </p>
      </div>
    </div>
  );
}

// ─── GameCard ─────────────────────────────────────────────────────────────────

function GameCard({
  game,
  username,
  selected,
  disabled,
  onClick,
}: {
  game: LichessRecentGame;
  username: string;
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const userLower = username.toLowerCase();
  const userSide: "white" | "black" =
    game.white.toLowerCase() === userLower ? "white" : "black";
  const opponentName = userSide === "white" ? game.black : game.white;
  const opponentRating = userSide === "white" ? game.blackRating : game.whiteRating;
  const userRating = userSide === "white" ? game.whiteRating : game.blackRating;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-xl border p-4 text-left transition-all duration-150 ${
        selected
          ? "border-indigo-400/60 bg-indigo-500/10 shadow-[0_0_0_1px_rgba(99,102,241,0.25)]"
          : "border-white/8 bg-white/[0.03] hover:border-white/18 hover:bg-white/[0.055]"
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {selected && <CheckCircle2 size={14} className="shrink-0 text-indigo-400" />}
            <p className="truncate text-sm font-bold text-white">
              vs {opponentName}
              {opponentRating !== null && (
                <span className="ml-1.5 text-xs font-semibold text-white/45">({opponentRating})</span>
              )}
            </p>
          </div>
          <p className="mt-0.5 truncate text-xs font-medium text-white/45">
            {game.opening ?? game.event ?? "Standard game"}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={`text-xs font-black ${resultColor(game.result, userSide)}`}>
            {resultLabel(game.result)}
          </span>
          {userRating !== null && (
            <span className="text-[10px] font-semibold text-white/30">
              You: {userRating}
            </span>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-white/40">
          <CalendarDays size={10} />
          {formatGameDate(game.date)}
        </span>
        <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-white/40">
          {formatTimeControl(game.timeControl)}
        </span>
        <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold capitalize text-white/40">
          {userSide}
        </span>
        {game.site && (
          <a
            href={game.site}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-indigo-300/60 hover:text-indigo-300 transition-colors"
          >
            <ExternalLink size={9} />
            Lichess
          </a>
        )}
      </div>
    </button>
  );
}

// ─── TrainingModeSelector ─────────────────────────────────────────────────────

function TrainingModeSelector({
  value,
  onChange,
}: {
  value: TrainingMode;
  onChange: (mode: TrainingMode) => void;
}) {
  const modes: Array<{
    id: TrainingMode;
    icon: ReactNode;
    label: string;
    tag: string;
    description: string;
    accentClass: string;
    activeClass: string;
  }> = [
    {
      id: "your-line",
      icon: <GitBranch size={18} />,
      label: "Your Line",
      tag: "Yourline mode",
      description:
        "Play your own 4-move plan from real positions in your game. Then compare it with the game continuation and engine feedback.",
      accentClass: "text-indigo-300",
      activeClass: "border-indigo-400/55 bg-indigo-500/10",
    },
    {
      id: "find-the-move",
      icon: <Target size={18} />,
      label: "Find the Move",
      tag: "Traditional GTM",
      description:
        "Find the exact move played in the game, move by move.",
      accentClass: "text-amber-300",
      activeClass: "border-amber-400/55 bg-amber-500/8",
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {modes.map((mode) => (
        <button
          key={mode.id}
          type="button"
          onClick={() => onChange(mode.id)}
          className={`rounded-xl border p-4 text-left transition-all duration-150 ${
            value === mode.id
              ? mode.activeClass
              : "border-white/8 bg-white/[0.03] hover:border-white/18 hover:bg-white/[0.05]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className={`${value === mode.id ? mode.accentClass : "text-white/40"} transition-colors`}>
              {mode.icon}
            </div>
            {value === mode.id && (
              <CheckCircle2 size={14} className={mode.accentClass} />
            )}
          </div>
          <p className="mt-2 text-sm font-black text-white">{mode.label}</p>
          <p className={`mt-0.5 text-[10px] font-bold uppercase tracking-wider ${mode.accentClass} opacity-70`}>
            {mode.tag}
          </p>
          <p className="mt-2 text-xs font-medium leading-5 text-white/55">{mode.description}</p>
        </button>
      ))}
    </div>
  );
}

// ─── SourceTab ────────────────────────────────────────────────────────────────

function SourceTab({
  active,
  disabled,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  disabled: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-10 flex-1 justify-center items-center gap-2 rounded-lg px-3 text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 ${
        active
          ? "bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          : "text-white/50 hover:bg-white/5 hover:text-white/80"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

// ─── PgnTrainingClient (main export) ─────────────────────────────────────────

export function PgnTrainingClient({
  showRatingSparring = false,
  titleRestoreBubble = null,
}: {
  showRatingSparring?: boolean;
  titleRestoreBubble?: ReactNode;
} = {}) {
  const { analyze } = useQuickPlayStockfish();
  const [setupStep, setSetupStep] = useState<SetupStep>(1);
  const [trainingMode, setTrainingMode] = useState<TrainingMode>("your-line");
  const [hasChosenTrainingMode, setHasChosenTrainingMode] = useState(false);
  const [sourceMode, setSourceMode] = useState<SourceMode>("lichess");
  const [pgnText, setPgnText] = useState(INITIAL_PGN);
  const [side, setSide] = useState<PgnTrainingSide>("white");
  const [trainingPhase, setTrainingPhase] = useState<PgnTrainingPhaseFilter>("any");
  const [progress, setProgress] = useState<GenerationProgress>(createInitialProgress);
  const [activeSet, setActiveSet] = useState<PgnTrainingStoredSet | null>(null);
  const [recentSets, setRecentSets] = useState<PgnTrainingStoredSet[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [lichessUsername, setLichessUsername] = useState("");
  const [lichessImportPending, setLichessImportPending] = useState(false);
  const [lichessImportError, setLichessImportError] = useState<string | null>(null);
  const [lichessGames, setLichessGames] = useState<LichessRecentGame[]>([]);
  const [selectedLichessGameId, setSelectedLichessGameId] = useState<string | null>(null);
  const [linkedLichessAccount, setLinkedLichessAccount] = useState<LinkedLichessAccount | null>(null);
  const [linkedLichessChecked, setLinkedLichessChecked] = useState(false);
  const [gtmCandidateGame, setGtmCandidateGame] = useState<GuessTheMoveCandidateGame | null>(null);
  const [gtmMode, setGtmMode] = useState<GuessTheMoveMode>("training");
  const [gtmBuildError, setGtmBuildError] = useState<string | null>(null);
  const generationTokenRef = useRef(0);
  const linkedLichessAutoLoadRef = useRef(false);

  const generating = progress.status === "running";

  const loadRecentSets = useCallback(async () => {
    try {
      const sets = await listRecentPgnTrainingSets(20);
      setRecentSets(sets.filter((set) => !set.ratingSparring).slice(0, 5));
    } catch {
      setRecentSets([]);
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => { void loadRecentSets(); }, [loadRecentSets]);

  useEffect(() => {
    let cancelled = false;

    const loadLinkedLichessAccount = async () => {
      try {
        const user = await readBrowserSessionUser();
        if (!user) {
          if (!cancelled) setLinkedLichessAccount(null);
          return;
        }
        const response = await fetch("/api/auth/lichess/account", { cache: "no-store" });
        if (response.status === 401) return;
        const payload = (await response.json()) as { account?: unknown };
        const account = isLinkedLichessAccount(payload.account) ? payload.account : null;
        if (cancelled) return;
        setLinkedLichessAccount(account);
        if (account?.username) setLichessUsername(account.username);
      } catch {
        if (!cancelled) setLinkedLichessAccount(null);
      } finally {
        if (!cancelled) setLinkedLichessChecked(true);
      }
    };

    void loadLinkedLichessAccount();

    return () => {
      cancelled = true;
    };
  }, []);

  const generateTrainingSet = useCallback(
    async (rawPgn: string, source: SourceMode) => {
      const token = generationTokenRef.current + 1;
      generationTokenRef.current = token;
      const phaseLabel = phaseFilterLabel(trainingPhase).toLowerCase();
      setProgress({
        status: "running",
        checked: 0,
        total: PGN_TRAINING_MAX_DETECTION_CANDIDATES,
        accepted: 0,
        message:
          trainingPhase === "any"
            ? "Finding balanced decision moments…"
            : `Finding ${phaseLabel} decision moments…`,
      });

      try {
        const game = parsePgnTrainingGame(rawPgn);
        const candidatePool = buildPgnTrainingCandidates(game, side, { phase: trainingPhase });
        const candidates = selectPgnTrainingDetectionCandidates(candidatePool, game.moves.length);

        setProgress((current) => ({
          ...current,
          total: candidates.length,
          message:
            candidates.length > 0
              ? "Checking positions with Stockfish…"
              : "No balanced candidates. Using spaced positions…",
        }));

        const accepted: CheckedCandidate[] = [];
        const checked: CheckedCandidate[] = [];

        for (const candidate of candidates) {
          if (generationTokenRef.current !== token) return;
          const result = await analyze(candidate.fen, {
            depth: PGN_TRAINING_DETECTION_DEPTH,
            movetimeMs: PGN_TRAINING_DETECTION_MOVETIME_MS,
            multiPv: 1,
          });
          const checkedCandidate: CheckedCandidate = { candidate, scoreCp: result.scoreCp, mateIn: result.mateIn };
          checked.push(checkedCandidate);
          if (isBalancedTrainingEval(result.scoreCp, result.mateIn)) {
            accepted.push(checkedCandidate);
          }
          setProgress({
            status: "running",
            checked: checked.length,
            total: candidates.length,
            accepted: accepted.length,
            message: "Checking positions with Stockfish…",
          });
          if (accepted.length >= PGN_TRAINING_TARGET_POSITIONS) break;
        }

        const selected: SelectedTrainingCandidate[] = accepted
          .slice(0, PGN_TRAINING_TARGET_POSITIONS)
          .map((item) => ({ candidate: item.candidate, scoreCp: item.scoreCp, source: "balanced" }));

        if (selected.length < PGN_TRAINING_TARGET_POSITIONS) {
          for (const item of checked) {
            if (selected.some((s) => s.candidate.id === item.candidate.id)) continue;
            if (item.mateIn !== null || item.scoreCp === null || Math.abs(item.scoreCp) > 350) continue;
            selected.push({ candidate: item.candidate, scoreCp: item.scoreCp, source: "balanced" });
            if (selected.length >= PGN_TRAINING_TARGET_POSITIONS) break;
          }
        }

        if (selected.length < PGN_TRAINING_TARGET_POSITIONS) {
          const fallbackPool = buildPgnTrainingFallbackCandidatePool(game, side, PGN_TRAINING_TARGET_POSITIONS, { phase: trainingPhase });
          const fallbackCandidates = selectPgnTrainingFallbackCandidates(fallbackPool, { targetCount: PGN_TRAINING_TARGET_POSITIONS });
          for (const candidate of fallbackCandidates) {
            if (selected.some((s) => s.candidate.id === candidate.id)) continue;
            selected.push({ candidate, scoreCp: null, source: "fallback" });
            if (selected.length >= PGN_TRAINING_TARGET_POSITIONS) break;
          }
        }

        if (selected.length < PGN_TRAINING_TARGET_POSITIONS) {
          throw new Error(
            trainingPhase === "any"
              ? `This game is too short to make ${TRAINING_MOMENT_COUNT_LABEL} training positions.`
              : `Not enough ${phaseFilterLabel(trainingPhase).toLowerCase()} positions in this game.`,
          );
        }

        const now = Date.now();
        const title = buildPgnTrainingTitle(
          game.headers,
          source === "board" ? "Board Line" : source === "lichess" ? "Lichess Game" : "Uploaded PGN",
        );
        const set: PgnTrainingStoredSet = {
          id: createTrainingSetId(),
          title,
          createdAt: now,
          updatedAt: now,
          source,
          side,
          positions: selected.map((item) => candidateToPositionRow(item.candidate, item.scoreCp)),
          ratingSparring: null,
        };

        const fallbackCount = selected.filter((item) => item.source === "fallback").length;
        await savePgnTrainingSet(set);
        if (generationTokenRef.current !== token) return;
        setActiveSet(set);
        setProgress({
          status: "ready",
          checked: checked.length,
          total: candidates.length,
          accepted: set.positions.length,
          message:
            fallbackCount > 0
              ? `Loaded ${TRAINING_MOMENT_COUNT_LABEL} positions (some spaced fallbacks).`
              : `${TRAINING_MOMENT_COUNT_LABEL} moments ready.`,
        });
        void loadRecentSets();
      } catch (error) {
        if (generationTokenRef.current !== token) return;
        setProgress({
          status: "error",
          checked: 0,
          total: 0,
          accepted: 0,
          message: error instanceof Error ? error.message : "Could not create training moments.",
        });
      }
    },
    [analyze, loadRecentSets, side, trainingPhase],
  );

  const handleFile = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPgnText(text);
    setSourceMode("pgn");
  }, []);

  const startFromPaste = useCallback(() => {
    void generateTrainingSet(pgnText, "pgn");
  }, [generateTrainingSet, pgnText]);

  const startFromBoard = useCallback(
    (manualPgn: string) => {
      setPgnText(manualPgn);
      void generateTrainingSet(manualPgn, "board");
    },
    [generateTrainingSet],
  );

  const selectedLichessGame = useMemo(
    () => lichessGames.find((game) => game.id === selectedLichessGameId) ?? null,
    [lichessGames, selectedLichessGameId],
  );

  const selectLichessGame = useCallback(
    (game: LichessRecentGame, usernameOverride?: string) => {
      const username = usernameOverride ?? lichessUsername;
      const resolvedSide = resolveTrainingSideFromPgn(game.pgn, username);
      setSelectedLichessGameId(game.id);
      setPgnText(game.pgn);
      setSourceMode("lichess");
      if (resolvedSide) setSide(resolvedSide);
      setProgress({
        status: "ready",
        checked: 0,
        total: 0,
        accepted: 0,
        message: null,
      });
    },
    [lichessUsername],
  );

  const loadLichessGames = useCallback(async () => {
    const username = lichessUsername.trim();
    if (!username) {
      setLichessImportError("Enter your Lichess username first.");
      return;
    }
    setSourceMode("lichess");
    setSetupStep(2);
    setLichessImportPending(true);
    setLichessImportError(null);
    setLichessGames([]);
    setSelectedLichessGameId(null);
    try {
      const response = await fetch(
        `/api/lichess/recent-games?username=${encodeURIComponent(username)}&max=10`,
      );
      const payload = (await response.json()) as { games?: unknown; username?: unknown; error?: unknown };
      if (!response.ok) {
        throw new Error(typeof payload.error === "string" ? payload.error : "Could not import recent games.");
      }
      if (!Array.isArray(payload.games)) throw new Error("Lichess did not return games for this user.");
      const games = payload.games.filter(isLichessRecentGame);
      if (games.length === 0) throw new Error("No finished standard games found for this user.");
      const resolvedUsername = typeof payload.username === "string" ? payload.username : username;
      setLichessGames(games);
      selectLichessGame(games[0]!, resolvedUsername);
      setProgress({
        status: "ready",
        checked: 0,
        total: 0,
        accepted: 0,
        message: null,
      });
    } catch (error) {
      setLichessImportError(error instanceof Error ? error.message : "Could not import recent games.");
    } finally {
      setLichessImportPending(false);
    }
  }, [lichessUsername, selectLichessGame]);

  useEffect(() => {
    if (!linkedLichessAccount?.username || linkedLichessAutoLoadRef.current) return;
    if (lichessUsername.trim().toLowerCase() !== linkedLichessAccount.username.trim().toLowerCase()) return;
    linkedLichessAutoLoadRef.current = true;
    setSourceMode("lichess");
    setSetupStep(2);
    void loadLichessGames();
  }, [linkedLichessAccount, lichessUsername, loadLichessGames]);

  const startFromLichess = useCallback(() => {
    if (!selectedLichessGame) {
      setLichessImportError("Choose a game first.");
      return;
    }
    void generateTrainingSet(selectedLichessGame.pgn, "lichess");
  }, [generateTrainingSet, selectedLichessGame]);

  const progressLabel = useMemo(() => {
    if (progress.status === "running") {
      if (progress.total === 0) return `Preparing ${TRAINING_MOMENT_COUNT_LABEL} positions…`;
      return `${progress.accepted}/${PGN_TRAINING_TARGET_POSITIONS} found · ${progress.checked}/${progress.total} checked`;
    }
    if (progress.status === "error") return "Could not create set";
    return null;
  }, [progress]);

  // ── Build GuessTheMoveCandidateGame from a PGN string ─────────────────────
  const buildGtmCandidateFromPgn = useCallback(
    (pgn: string, targetSide: "white" | "black"): GuessTheMoveCandidateGame | null => {
      try {
        const game = parseGuessTheMovePgn(pgn);
        const targetMoves = getGuessTheMoveTargetMoves(game, targetSide);
        if (targetMoves.length === 0) {
          setGtmBuildError("This game has no moves on the selected side.");
          return null;
        }
        const targetPlayerName =
          targetSide === "white"
            ? (game.headers.White ?? null)
            : (game.headers.Black ?? null);
        const opponentName =
          targetSide === "white"
            ? (game.headers.Black ?? null)
            : (game.headers.White ?? null);
        return {
          id: `your-games-gtm:${Date.now()}`,
          sourcePositionId: "",
          gameHash: pgn.slice(0, 40),
          pgn: game.pgn,
          headers: game.headers,
          rootFen: game.rootFen,
          startsFromFen: game.startsFromFen,
          targetSide,
          targetPlayerName,
          opponentName,
          event: game.headers.Event ?? null,
          year: null,
          result: game.headers.Result ?? null,
          moveCount: game.moves.length,
          moves: game.moves,
          targetMoves,
        };
      } catch (err) {
        setGtmBuildError(err instanceof Error ? err.message : "Could not parse this game.");
        return null;
      }
    },
    [],
  );

  // ── Inline Find the Move flow ─────────────────────────────────────────────
  if (gtmCandidateGame) {
    return (
      <TraditionalGtmSession
        key={gtmCandidateGame.id}
        game={gtmCandidateGame}
        mode={gtmMode}
        lessonTitle={gtmCandidateGame.targetPlayerName ?? "Your game"}
        onExit={() => setGtmCandidateGame(null)}
      />
    );
  }

  // ── Active training session ───────────────────────────────────────────────
  if (activeSet) {
    return (
      <QuickPlayClient
        positions={activeSet.positions}
        sessionSource={{
          mode: "custom_pgn",
          setId: activeSet.id,
          setTitle: activeSet.title,
          ratingSparring: activeSet.ratingSparring ?? null,
        }}
      />
    );
  }

  // ─── Main setup UI ────────────────────────────────────────────────────────
  const sourceSummary =
    sourceMode === "lichess" && selectedLichessGame
      ? gameReviewLabel(selectedLichessGame, lichessUsername)
      : sourceMode === "pgn" && pgnText.trim()
        ? "PGN loaded"
        : sourceMode === "board" && pgnText.trim()
          ? "Board line loaded"
          : "Choose a source";
  const canStartFromCurrentSource =
    sourceMode === "lichess" ? selectedLichessGame !== null : sourceMode === "pgn" ? pgnText.trim().length > 0 : false;
  const setupStepLabels = [
    { step: 1 as const, label: "Mode" },
    { step: 2 as const, label: "Game" },
    { step: 3 as const, label: "Start" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 text-white">

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-300/70">
                Train from your own games
              </p>
              {titleRestoreBubble}
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">Your Games</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {setupStepLabels.map((item) => {
              const isActive = setupStep === item.step;
              const isDone = setupStep > item.step;
              const isReachable = item.step <= setupStep || (item.step === 3 && canStartFromCurrentSource);
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => {
                    if (isReachable) setSetupStep(item.step);
                  }}
                  disabled={!isReachable}
                  className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-35 ${
                    isActive
                      ? "border-emerald-300/35 bg-emerald-400/12 text-emerald-100"
                      : isDone
                        ? "border-white/10 bg-white/[0.05] text-white/70 hover:bg-white/[0.08]"
                        : "border-white/8 bg-white/[0.025] text-white/35 hover:text-white/60"
                  }`}
                >
                  <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] ${
                    isActive || isDone ? "bg-emerald-400 text-[#07110d]" : "bg-white/10 text-white/45"
                  }`}>
                    {isDone ? <CheckCircle2 size={12} /> : item.step}
                  </span>
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {(progress.status === "running" || progress.status === "error") && (
          <div className={`rounded-xl border px-4 py-3 text-sm ${
            progress.status === "error"
              ? "border-rose-400/25 bg-rose-500/10 text-rose-100"
              : "border-indigo-300/20 bg-indigo-500/10 text-indigo-50"
          }`}>
            {progressLabel && <p className="font-black">{progressLabel}</p>}
            {progress.message && (
              <p className={`text-xs font-semibold ${progressLabel ? "mt-1 opacity-65" : ""}`}>
                {progress.message}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5">

          {/* Step 1: Mode */}
          <section className={`rounded-2xl border p-5 shadow-[0_8px_40px_rgba(0,0,0,0.2)] transition ${
            setupStep === 1 ? "border-indigo-300/20 bg-[#0d1118]" : "border-white/8 bg-[#0d1118]/80"
          }`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-500/80 text-xs font-black text-white">
                  {setupStep > 1 ? <CheckCircle2 size={15} /> : "1"}
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-white">Choose training mode</h2>
                  {setupStep > 1 && (
                    <p className="mt-0.5 truncate text-xs font-semibold text-white/45">
                      {trainingModeLabel(trainingMode)}
                    </p>
                  )}
                </div>
              </div>
              {setupStep > 1 && (
                <button
                  type="button"
                  onClick={() => setSetupStep(1)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-white/55 transition hover:bg-white/5 hover:text-white"
                >
                  Change
                </button>
              )}
            </div>
            {setupStep === 1 && (
              <div className="mt-4">
                <TrainingModeSelector
                  value={trainingMode}
                  onChange={(mode) => {
                    setTrainingMode(mode);
                    setHasChosenTrainingMode(true);
                  }}
                />
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSetupStep(2)}
                    disabled={!hasChosenTrainingMode}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-black text-[#04140e] shadow-[0_4px_0_rgba(4,120,87,0.35)] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none"
                  >
                    Continue
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </section>

          {setupStep >= 2 && (
          /* Step 2: Source */
          <section className={`rounded-2xl border p-5 shadow-[0_8px_40px_rgba(0,0,0,0.2)] transition ${
            setupStep === 2 ? "border-sky-300/20 bg-[#0d1118]" : "border-white/8 bg-[#0d1118]/80"
          }`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky-500/80 text-xs font-black text-white">
                  {setupStep > 2 ? <CheckCircle2 size={15} /> : "2"}
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-white">Load a game</h2>
                  {setupStep !== 2 && (
                    <p className="mt-0.5 truncate text-xs font-semibold text-white/45">
                      {sourceModeLabel(sourceMode)} · {sourceSummary}
                    </p>
                  )}
                </div>
              </div>
              {setupStep !== 2 ? (
                <button
                  type="button"
                  onClick={() => setSetupStep(2)}
                  className="w-fit rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-white/55 transition hover:bg-white/5 hover:text-white"
                >
                  Change
                </button>
              ) : (
                <div className="flex w-full items-center gap-1 rounded-xl border border-white/8 bg-white/[0.03] p-1 sm:w-auto">
                  <SourceTab
                    active={sourceMode === "lichess"}
                    disabled={generating}
                    icon={<User size={13} />}
                    label="Lichess"
                    onClick={() => setSourceMode("lichess")}
                  />
                  <SourceTab
                    active={sourceMode === "pgn"}
                    disabled={generating}
                    icon={<Upload size={13} />}
                    label="PGN"
                    onClick={() => setSourceMode("pgn")}
                  />
                  <SourceTab
                    active={sourceMode === "board"}
                    disabled={generating}
                    icon={<Layers size={13} />}
                    label="Board"
                    onClick={() => setSourceMode("board")}
                  />
                </div>
              )}
            </div>

            {setupStep === 2 && (
            <div className="mt-4">
            {/* Lichess source */}
            {sourceMode === "lichess" && (
              <div className="flex flex-col gap-4">
                {linkedLichessAccount && (
                  <div className="flex flex-col gap-3 rounded-xl border border-emerald-300/15 bg-emerald-400/8 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-200/70">
                        Connected Lichess
                      </p>
                      <p className="mt-1 truncate text-sm font-black text-white">
                        {linkedLichessAccount.username}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLichessUsername(linkedLichessAccount.username);
                        void loadLichessGames();
                      }}
                      disabled={generating || lichessImportPending}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-black text-[#04140e] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CloudDownload size={14} />
                      Use latest games
                    </button>
                  </div>
                )}
                <form
                  className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end"
                  onSubmit={(e) => { e.preventDefault(); void loadLichessGames(); }}
                >
                  <label className="flex-1">
                    <span className="mb-2 block text-xs font-bold text-white/60">Lichess username</span>
                    <div className="relative">
                      <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
                      <input
                        value={lichessUsername}
                        onChange={(e) => { setLichessUsername(e.target.value); setLichessImportError(null); }}
                        disabled={generating || lichessImportPending}
                        placeholder="e.g. DrNykterstein"
                        className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] pl-9 pr-4 text-sm font-semibold text-white outline-none placeholder:text-white/25 focus:border-indigo-400/60 focus:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-60 transition"
                      />
                    </div>
                  </label>
                  <button
                    type="submit"
                    disabled={generating || lichessImportPending}
                    className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-black text-white shadow-[0_4px_0_rgba(67,56,202,0.4)] transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-white/8 disabled:text-white/30 disabled:shadow-none"
                  >
                    <Search size={15} />
                    {lichessImportPending ? "Loading…" : "Load games"}
                  </button>
                </form>

                {lichessImportError && (
                  <p className="rounded-xl border border-rose-400/20 bg-rose-500/8 px-4 py-3 text-xs font-semibold text-rose-200">
                    {lichessImportError}
                  </p>
                )}

                {lichessGames.length === 0 && !lichessImportError && (
                  <div className="grid min-h-[140px] place-items-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-center">
                    <div>
                      <CloudDownload className="mx-auto h-9 w-9 text-white/20" />
                      <p className="mt-3 text-sm font-semibold text-white/50">
                        Enter your Lichess username to load recent games
                      </p>
                      <p className="mt-1 text-xs text-white/30">
                        Up to 10 most recent standard games
                      </p>
                    </div>
                  </div>
                )}

                {lichessGames.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-white/40">
                        {lichessGames.length} recent games
                      </p>
                    </div>
                    <div className="grid max-h-[340px] gap-2 overflow-y-auto pr-0.5">
                      {lichessGames.map((game) => (
                        <GameCard
                          key={game.id}
                          game={game}
                          username={lichessUsername}
                          selected={selectedLichessGameId === game.id}
                          disabled={generating}
                          onClick={() => selectLichessGame(game)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PGN source */}
            {sourceMode === "pgn" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-bold text-white/70 hover:bg-white/[0.07] transition">
                    <Upload size={14} />
                    Upload .pgn file
                    <input type="file" accept=".pgn,.txt" onChange={handleFile} disabled={generating} className="hidden" />
                  </label>
                </div>
                <textarea
                  value={pgnText}
                  onChange={(e) => {
                    setPgnText(e.target.value);
                  }}
                  disabled={generating}
                  placeholder="Or paste a PGN here…"
                  className="min-h-[220px] w-full resize-y rounded-xl border border-white/10 bg-white/[0.03] p-4 font-mono text-sm leading-6 text-white/80 outline-none placeholder:text-white/20 focus:border-indigo-400/50 focus:bg-white/[0.05] transition"
                />
              </div>
            )}

            {/* Board source */}
            {sourceMode === "board" && (
              <ManualBoardBuilder disabled={generating} onUseLine={startFromBoard} />
            )}
            {sourceMode !== "board" && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSetupStep(3)}
                  disabled={!canStartFromCurrentSource}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-black text-[#04140e] shadow-[0_4px_0_rgba(4,120,87,0.35)] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none"
                >
                  Continue
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
            </div>
            )}
          </section>
          )}

          {setupStep >= 3 && (
          /* Step 3: Configure + Start */
          <section className={`rounded-2xl border p-5 shadow-[0_8px_40px_rgba(0,0,0,0.2)] transition ${
            setupStep === 3 ? "border-emerald-300/20 bg-[#0d1118]" : "border-white/8 bg-[#0d1118]/60"
          }`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-500/80 text-xs font-black text-white">3</span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-white">Configure & start</h2>
                  {setupStep !== 3 && (
                    <p className="mt-0.5 truncate text-xs font-semibold text-white/35">
                      {canStartFromCurrentSource ? "Ready when you are" : "Load a game first"}
                    </p>
                  )}
                </div>
              </div>
              {setupStep !== 3 && canStartFromCurrentSource && (
                <button
                  type="button"
                  onClick={() => setSetupStep(3)}
                  className="w-fit rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-white/55 transition hover:bg-white/5 hover:text-white"
                >
                  Configure
                </button>
              )}
            </div>

            {setupStep === 3 && (
            <div className="grid gap-4">
              {/* Side selector */}
              <div className="grid gap-2 sm:grid-cols-[120px_1fr] sm:items-center">
                <span className="text-xs font-bold text-white/50">Train as</span>
                <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-white/8 bg-white/[0.03]">
                  {(["white", "black"] as const).map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSide(color)}
                      disabled={generating}
                      className={`h-9 text-xs font-bold capitalize transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        side === color
                          ? "bg-emerald-600/70 text-white"
                          : "text-white/50 hover:bg-white/5 hover:text-white/80"
                      }`}
                    >
                      {color}
                    </button>
                  ))}
                </div>
              </div>

              {trainingMode === "your-line" ? (
                <>
                  {/* Phase selector */}
                  <div className="grid gap-2 sm:grid-cols-[120px_1fr] sm:items-center">
                    <span className="text-xs font-bold text-white/50">Game phase</span>
                    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-white/8 bg-white/[0.03] sm:grid-cols-4">
                      {TRAINING_PHASES.map((phase) => (
                        <button
                          key={phase.value}
                          type="button"
                          onClick={() => setTrainingPhase(phase.value)}
                          disabled={generating}
                          className={`h-9 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            trainingPhase === phase.value
                              ? "bg-emerald-600/70 text-white"
                              : "text-white/50 hover:bg-white/5 hover:text-white/80"
                          }`}
                        >
                          {phase.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* CTA */}
                  {sourceMode === "lichess" ? (
                    <button
                      type="button"
                      onClick={startFromLichess}
                      disabled={generating || !selectedLichessGame}
                      className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-black text-white shadow-[0_4px_0_rgba(4,120,87,0.35)] transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-white/8 disabled:text-white/30 disabled:shadow-none"
                    >
                      {generating ? (
                        <>
                          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                          Finding moments…
                        </>
                      ) : (
                        <>
                          Find {TRAINING_MOMENT_COUNT_LABEL} moments
                          <ArrowRight size={16} />
                        </>
                      )}
                    </button>
                  ) : sourceMode === "pgn" && pgnText.trim() ? (
                    <button
                      type="button"
                      onClick={startFromPaste}
                      disabled={generating}
                      className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-black text-white shadow-[0_4px_0_rgba(4,120,87,0.35)] transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-white/8 disabled:text-white/30 disabled:shadow-none"
                    >
                      {generating ? "Finding moments…" : <>Find {TRAINING_MOMENT_COUNT_LABEL} moments <ArrowRight size={16} /></>}
                    </button>
                  ) : (
                    <div className="mt-1 grid h-12 place-items-center rounded-xl border border-dashed border-white/8 text-xs font-semibold text-white/30">
                      {sourceMode === "board" ? "Build a line on the board above" : "Select a game above to continue"}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Pick a style */}
                  <div className="grid gap-2 sm:grid-cols-[120px_1fr] sm:items-start">
                    <span className="mt-2 text-xs font-bold text-white/50">Pick a style</span>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {([
                        { id: "training" as const, label: "Training mode", desc: "Make your move, see actual play." },
                        { id: "exact" as const, label: "Exact mode", desc: "Must find exact move." },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setGtmMode(opt.id)}
                          className={`rounded-xl border p-3 text-left transition ${
                            gtmMode === opt.id
                              ? "border-emerald-500/55 bg-emerald-500/8"
                              : "border-white/8 bg-white/[0.03] hover:border-white/18 hover:bg-white/[0.05]"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-black text-white">{opt.label}</p>
                            {gtmMode === opt.id && <CheckCircle2 size={13} className="text-emerald-400" />}
                          </div>
                          <p className="mt-1 text-[10px] font-medium leading-4 text-white/40">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {gtmBuildError && (
                    <p className="mt-2 rounded-xl border border-rose-400/20 bg-rose-500/8 px-4 py-3 text-xs font-semibold text-rose-200">
                      {gtmBuildError}
                    </p>
                  )}

                  {/* Start Find the Move button */}
                  <button
                    type="button"
                    disabled={!pgnText.trim()}
                    onClick={() => {
                      if (!pgnText.trim()) return;
                      setGtmBuildError(null);
                      const candidate = buildGtmCandidateFromPgn(pgnText, side);
                      if (candidate) setGtmCandidateGame(candidate);
                    }}
                    className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-black text-white shadow-[0_4px_0_rgba(4,120,87,0.35)] transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-white/8 disabled:text-white/30 disabled:shadow-none"
                  >
                    {pgnText.trim() ? (
                      <>
                        <Target size={16} />
                        Start Find the Move
                        <ArrowRight size={16} />
                      </>
                    ) : "Select a game above to continue"}
                  </button>
                </>
              )}
            </div>
            )}
          </section>
          )}
        </div>

        {/* Sidebar: Recent sets */}
        <aside className="flex flex-col gap-4">
          <div className="rounded-2xl border border-white/8 bg-[#0d1118] p-5 shadow-[0_8px_40px_rgba(0,0,0,0.2)]">
            <div className="flex items-center gap-2.5">
              <User size={16} className="text-emerald-300/65" />
              <div>
                <p className="text-sm font-black text-white">Lichess account</p>
                <p className="text-[10px] font-semibold text-white/35">Used to load recent standard games</p>
              </div>
            </div>
            {!linkedLichessChecked ? (
              <p className="mt-4 text-xs font-semibold text-white/35">Checking connection...</p>
            ) : linkedLichessAccount ? (
              <div className="mt-4 rounded-xl border border-emerald-300/15 bg-emerald-400/8 p-3">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-200/70">
                  Connected as
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-black text-white">{linkedLichessAccount.username}</p>
                  {linkedLichessAccount.profile_url && (
                    <a
                      href={linkedLichessAccount.profile_url}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-lg p-1.5 text-emerald-200/60 transition hover:bg-emerald-300/10 hover:text-emerald-100"
                      aria-label="Open Lichess profile"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3">
                <p className="text-xs font-semibold leading-5 text-white/45">
                  Link Lichess in Settings to skip username entry here.
                </p>
                <a
                  href="/settings?tab=accounts"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-black text-emerald-300/75 transition hover:text-emerald-200"
                >
                  Open settings <ChevronRight size={13} />
                </a>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#0d1118] p-5 shadow-[0_8px_40px_rgba(0,0,0,0.2)]">
            <div className="mb-4 flex items-center gap-2.5">
              <FolderOpen size={16} className="text-white/40" />
              <div>
                <p className="text-sm font-black text-white">Recent sets</p>
                <p className="text-[10px] font-semibold text-white/35">Saved in this browser</p>
              </div>
            </div>

            {!storageReady ? (
              <p className="text-xs font-semibold text-white/30">Loading…</p>
            ) : recentSets.length === 0 ? (
              <div className="grid min-h-[180px] place-items-center rounded-xl border border-dashed border-white/8 bg-white/[0.02] p-5 text-center">
                <div>
                  <FolderOpen className="mx-auto h-10 w-10 text-white/15" />
                  <p className="mt-3 text-xs font-bold text-white/40">No saved sets yet</p>
                  <p className="mt-1 text-[10px] text-white/25">Generate your first set above</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {recentSets.map((set) => (
                  <div key={set.id} className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveSet(set)}
                        disabled={generating}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-black text-white hover:text-indigo-300 transition-colors">
                          {set.title}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-white/35">
                          {set.positions.length} moments · {set.side}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveSet(set)}
                          disabled={generating}
                          className="rounded-lg p-1.5 text-white/30 hover:bg-indigo-500/15 hover:text-indigo-300 transition-colors"
                          aria-label="Open set"
                        >
                          <ChevronRight size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={async () => { await deletePgnTrainingSet(set.id); await loadRecentSets(); }}
                          disabled={generating}
                          className="rounded-lg p-1.5 text-white/25 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
                          aria-label="Delete set"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>


          {showRatingSparring && (
            <div className="rounded-2xl border border-amber-400/15 bg-amber-400/5 p-5">
              <div className="flex items-center gap-2">
                <Swords size={15} className="text-amber-400/70" />
                <p className="text-xs font-black text-white/60">Rating Sparring</p>
              </div>
              <p className="mt-2 text-[11px] font-medium leading-4 text-white/40">
                Train against real internet players by ELO band.
              </p>
              <a
                href="/train/rating-sparring"
                className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-400/70 hover:text-amber-400 transition-colors"
              >
                Go to Rating Sparring <ChevronRight size={12} />
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
