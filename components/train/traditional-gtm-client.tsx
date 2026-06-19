"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  Target,
} from "lucide-react";
import { useModeBriefDisclosure, ModeBrief, ModeBriefRestoreBubble } from "@/components/mode-brief";


import {
  Chessground,
  type ChessgroundApi,
  type ChessgroundConfig,
  type ChessgroundKey as Key,
} from "@/components/chessboard/chessground-runtime";
import {
  isSameGuessTheMoveMove,
  resolveGuessTheMoveUnlockedLessons,
  type GuessTheMoveCandidateGame,
  type GuessTheMoveMainlineMove,
  type GuessTheMoveUnlockedLesson,
} from "@/lib/guess-the-move";
import { toDests } from "@/lib/chess-engine-helpers";
import { readTrainingPathProgress } from "@/lib/training-path-progress";
import { DecisionTrainingSessionView } from "@/components/quick-play/decision-training-session-view";
import { useBoardResize } from "@/lib/board-resize";
import { useChessgroundLayoutSync } from "@/lib/chessground-layout-sync";
import {
  closeUnlockedAudioContext,
  getUnlockedAudioContext,
  startAudioUnlockTracking,
} from "@/lib/audio-unlock";
import { playChessMoveSound, type ChessMoveSoundType } from "@/lib/chess-move-sound";
import { saveAnalysisSnapshot, type AnalysisSnapshot } from "@/lib/analysis-board-storage";
import { STOCKFISH_BEST_MOVE_DRAWABLE } from "@/lib/chessground-best-move-arrow";
import { useQuickPlayStockfish, type AnalysisResult } from "@/lib/quick-play-stockfish";
import { formatStockfishEval, type StockfishMultiPvLine } from "@/lib/stockfish-insight";
import { appendTrainingSession } from "@/lib/training-session-storage";


export type GuessTheMoveMode = "training" | "exact";

const MODES: Array<{
  id: GuessTheMoveMode;
  title: string;
  eyebrow: string;
  description: string;
}> = [
  {
    id: "training",
    title: "Training Mode",
    eyebrow: "Recommended",
    description:
      "Make your move, compare it with the historical move, then continue from the real game line.",
  },
  {
    id: "exact",
    title: "Exact Mode",
    eyebrow: "Classic GTM",
    description:
      "Find the exact move played in the game. If you miss it, retry or reveal before moving on.",
  },
];

type LessonGamesResponse =
  | {
      lesson: {
        id: string;
        title: string;
        unitId: string;
        unitTitle: string;
      };
      games: GuessTheMoveCandidateGame[];
    }
  | { error: string };

type SessionFeedback =
  | {
      tone: "match";
      title: string;
      detail: string;
    }
  | {
      tone: "miss";
      title: string;
      detail: string;
      targetMove: GuessTheMoveMainlineMove;
    };

type SessionStats = {
  exact: number;
  revealed: number;
  missed: number;
};

type GtmAnalyze = ReturnType<typeof useQuickPlayStockfish>["analyze"];
type GtmAnalyzeOptions = NonNullable<Parameters<GtmAnalyze>[1]>;

const PENDING_EVAL = "...";
const MISSING_EVAL = "--";

function hasScoredLine(line: StockfishMultiPvLine | null | undefined): boolean {
  if (!line) return false;
  return Boolean(line.bestMoveUci || line.scoreCp !== null || line.mateIn !== null);
}

function hasUsableGtmAnalysis(result: AnalysisResult): boolean {
  return Boolean(
    result.bestMoveUci ||
      result.scoreCp !== null ||
      result.mateIn !== null ||
      result.multiPv.some(hasScoredLine),
  );
}

async function analyzeGtmPosition(
  analyze: GtmAnalyze,
  fen: string,
  options: GtmAnalyzeOptions,
): Promise<AnalysisResult> {
  const first = await analyze(fen, options);
  if (hasUsableGtmAnalysis(first)) return first;

  return analyze(fen, {
    ...options,
    searchMode: "summary",
    priority: "normal",
  });
}

function getPrimaryAnalysisLine(result: AnalysisResult): StockfishMultiPvLine | null {
  const firstLine = result.multiPv[0] ?? null;
  if (firstLine) return firstLine;
  if (!result.bestMoveUci && result.scoreCp === null && result.mateIn === null) return null;

  return {
    multipv: 1,
    bestMoveUci: result.bestMoveUci,
    scoreCp: result.scoreCp,
    mateIn: result.mateIn,
    pvUci: result.bestMoveUci ? [result.bestMoveUci] : [],
  };
}

function sanForUci(fen: string, uci: string | null): string {
  if (!uci) return "...";
  const tempChess = new Chess(fen);
  const fromSq = uci.slice(0, 2);
  const toSq = uci.slice(2, 4);
  const promo = uci.length === 5 ? (uci[4] as "q" | "r" | "b" | "n") : undefined;
  try {
    const applied = tempChess.move({ from: fromSq, to: toSq, promotion: promo });
    return applied?.san ?? "...";
  } catch {
    return "...";
  }
}

function groupUnlockedLessons(lessons: GuessTheMoveUnlockedLesson[]) {
  const groups: Array<{
    unitId: string;
    unitTitle: string;
    lessons: GuessTheMoveUnlockedLesson[];
  }> = [];
  const byUnit = new Map<string, (typeof groups)[number]>();

  for (const lesson of lessons) {
    let group = byUnit.get(lesson.unitId);
    if (!group) {
      group = {
        unitId: lesson.unitId,
        unitTitle: lesson.unitTitle,
        lessons: [],
      };
      byUnit.set(lesson.unitId, group);
      groups.push(group);
    }
    group.lessons.push(lesson);
  }

  return groups;
}

function formatMovePrefix(move: Pick<GuessTheMoveMainlineMove, "moveNumber" | "side">): string {
  return move.side === "white" ? `${move.moveNumber}.` : `${move.moveNumber}...`;
}

function moveLabel(move: GuessTheMoveMainlineMove): string {
  return `${formatMovePrefix(move)} ${move.san}`;
}

function parseUciMove(uci: string): { from: string; to: string; promotion?: string } | null {
  const normalized = uci.trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(normalized)) return null;
  return {
    from: normalized.slice(0, 2),
    to: normalized.slice(2, 4),
    promotion: normalized.length === 5 ? normalized[4] : undefined,
  };
}

function applyHistoricalMove(chess: Chess, move: GuessTheMoveMainlineMove): boolean {
  const parsed = parseUciMove(move.uci);
  if (!parsed) return false;
  try {
    return Boolean(chess.move(parsed));
  } catch {
    return false;
  }
}

function pickGame(games: GuessTheMoveCandidateGame[]): GuessTheMoveCandidateGame | null {
  if (games.length === 0) return null;
  const index = Math.floor(Math.random() * games.length);
  return games[index] ?? games[0] ?? null;
}



export function TraditionalGtmSession({
  game,
  mode,
  lessonTitle,
  onExit,
}: {
  game: GuessTheMoveCandidateGame;
  mode: GuessTheMoveMode;
  lessonTitle: string;
  onExit: () => void;
}) {

  const boardRef = useRef<HTMLDivElement | null>(null);
  const boardShellRef = useRef<HTMLDivElement | null>(null);
  const sidePanelRef = useRef<HTMLElement | null>(null);
  const saveMenuRef = useRef<HTMLDivElement | null>(null);
  const saveMenuPanelRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const notationContainerRef = useRef<HTMLDivElement | null>(null);

  const cgRef = useRef<ChessgroundApi | null>(null);
  const chessRef = useRef(new Chess(game.rootFen));
  const handleAfterRef = useRef<(orig: Key, dest: Key) => void>(() => undefined);
  const completionRecordedRef = useRef(false);
  const [fen, setFen] = useState(game.rootFen);
  const [currentPly, setCurrentPly] = useState(0);
  const [visiblePlyCount, setVisiblePlyCount] = useState(0);
  const [feedback, setFeedback] = useState<SessionFeedback | null>(null);
  const [stats, setStats] = useState<SessionStats>({ exact: 0, revealed: 0, missed: 0 });

  // Review states
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [branchMoves, setBranchMoves] = useState<string[]>([]);
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [pendingUserGuess, setPendingUserGuess] = useState<string | null>(null);
  const [pendingUserMove, setPendingUserMove] = useState<[Key, Key] | null>(null);
  const [revealArrow, setRevealArrow] = useState<{ from: string; to: string } | null>(null);
  const { analyze } = useQuickPlayStockfish();
  const analyzePosition = useCallback(
    (fen: string, options: GtmAnalyzeOptions) => analyzeGtmPosition(analyze, fen, options),
    [analyze],
  );
  const [trainingAnalysis, setTrainingAnalysis] = useState<{
    userMove: { san: string; evalStr: string };
    gameMove: { san: string; evalStr: string };
    sfMove: { san: string; evalStr: string };
  } | null>(null);
  const [evalsCollapsed, setEvalsCollapsed] = useState(false);

  const activePly = reviewPly !== null ? reviewPly : (visiblePlyCount - 1);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const el = activeMoveRef.current;
    const container = notationContainerRef.current;
    if (el && container) {
      const elTop = el.offsetTop;
      const elHeight = el.offsetHeight;
      const containerHeight = container.clientHeight;
      const containerScrollTop = container.scrollTop;

      if (elTop < containerScrollTop) {
        container.scrollTo({ top: elTop, behavior: "smooth" });
      } else if (elTop + elHeight > containerScrollTop + containerHeight) {
        container.scrollTo({ top: elTop + elHeight - containerHeight, behavior: "smooth" });
      }
    }
  }, [activePly]);

  useEffect(() => {
    startAudioUnlockTracking();
    return () => {
      void closeUnlockedAudioContext(audioRef);
    };
  }, []);

  const playMoveSound = useCallback((san: string) => {
    try {
      const context = getUnlockedAudioContext(audioRef);
      if (!context) return;
      const isCapture = san.includes("x");
      const isCheck = san.includes("+") || san.includes("#");
      const soundType: ChessMoveSoundType = isCheck ? "check" : isCapture ? "capture" : "move";
      playChessMoveSound(context, soundType);
    } catch {
      // Best-effort move sound.
    }
  }, []);

  const {
    boardShellStyle,
    showResizeHandle,
    isResizing,
    onResizeHandlePointerDown,
  } = useBoardResize({ enabled: true, boardElementRef: boardShellRef });
  useChessgroundLayoutSync({ boardRef, cgRef });

  const targetColor = game.targetSide;
  const activeOrientation = boardFlipped
    ? (targetColor === "white" ? "black" : "white")
    : targetColor;

  const currentMove = game.moves[currentPly] ?? null;
  const sessionDone = currentPly >= game.moves.length;
  const targetMoveCount = game.targetMoves.length;
  const waitingForTarget = Boolean(currentMove && currentMove.side === targetColor);
  const lastVisibleMove = visiblePlyCount > 0 ? (game.moves[visiblePlyCount - 1] ?? null) : null;

  useEffect(() => {
    if (!sessionDone || completionRecordedRef.current) return;
    completionRecordedRef.current = true;

    const completedDecisions = targetMoveCount > 0
      ? targetMoveCount
      : Math.max(1, stats.exact + stats.missed + stats.revealed);
    const setAccuracy = targetMoveCount > 0
      ? Math.round((stats.exact / targetMoveCount) * 1000) / 10
      : 0;
    const now = Date.now();

    appendTrainingSession({
      id: `gtm:${game.gameHash}:${now}`,
      createdAt: now,
      mode: "guess_the_move",
      setId: `gtm:${game.gameHash}`,
      setTitle: game.targetPlayerName
        ? `${game.targetPlayerName} - ${lessonTitle}`
        : `Guess The Move - ${lessonTitle}`,
      setAccuracy,
      completedPuzzles: completedDecisions,
      topCriticalCount: stats.missed + stats.revealed,
      focus: null,
      openingStats: [],
    });
  }, [game.gameHash, game.targetPlayerName, lessonTitle, sessionDone, stats, targetMoveCount]);

  const getActiveFen = useCallback(() => {
    if (reviewPly === null) return fen;
    if (branchMoves.length === 0) {
      if (reviewPly === -1) return game.rootFen;
      return game.moves[reviewPly]?.afterFen ?? game.rootFen;
    }
    const anchorFen = reviewPly === -1 ? game.rootFen : (game.moves[reviewPly]?.afterFen ?? game.rootFen);
    const tempChess = new Chess(anchorFen);
    for (const uci of branchMoves) {
      const parsed = parseUciMove(uci);
      if (parsed) {
        try {
          tempChess.move(parsed);
        } catch {}
      }
    }
    return tempChess.fen();
  }, [fen, reviewPly, branchMoves, game.rootFen, game.moves]);



  const checkmateEvalBarWhitePercent = null;
  const analysisBarValue = 50;

  const syncBoard = useCallback(() => {
    const isReviewing = reviewPly !== null;
    const currentActiveFen = getActiveFen();
    const activeChess = new Chess(currentActiveFen);
    const turnColor = activeChess.turn() === "w" ? "white" : "black";

    let canMove = false;
    let movableColor: "white" | "black" | "both" | undefined = undefined;
    let dests = new Map();

    if (isReviewing) {
      canMove = true;
      movableColor = "both";
      dests = toDests(activeChess) as Map<Key, Key[]>;
    } else {
      canMove = waitingForTarget && !sessionDone && !pendingUserGuess;
      movableColor = canMove ? targetColor : undefined;
      dests = canMove ? (toDests(activeChess) as Map<Key, Key[]>) : new Map();
    }

    cgRef.current?.set({
      fen: currentActiveFen,
      orientation: activeOrientation,
      turnColor,
      movable: {
        free: false,
        color: movableColor,
        dests,
        showDests: canMove,
        events: {
          after: (orig, dest) => handleAfterRef.current(orig, dest),
        },
      },
      premovable: { enabled: false },
      drawable: {
        ...STOCKFISH_BEST_MOVE_DRAWABLE,
        shapes: revealArrow
          ? [
              {
                orig: revealArrow.from as Key,
                dest: revealArrow.to as Key,
                brush: "green",
              },
            ]
          : [],
      },
      draggable: {
        enabled: canMove,
        distance: 3,
        autoDistance: true,
        showGhost: true,
      },
      selectable: { enabled: canMove },
      lastMove: isReviewing
        ? undefined
        : pendingUserMove
          ? pendingUserMove
          : lastVisibleMove
          ? ([lastVisibleMove.uci.slice(0, 2) as Key, lastVisibleMove.uci.slice(2, 4) as Key] as [Key, Key])
          : undefined,
    });
  }, [reviewPly, getActiveFen, waitingForTarget, sessionDone, targetColor, pendingUserMove, lastVisibleMove, pendingUserGuess, activeOrientation, revealArrow]);

  const advanceOpponentMoves = useCallback((startPly: number) => {
    let nextPly = startPly;
    const chess = new Chess(game.rootFen);
    for (let i = 0; i < startPly; i++) {
      const move = game.moves[i];
      if (move) {
        applyHistoricalMove(chess, move);
      }
    }
    let lastPlayedOpponentSan: string | null = null;

    while (nextPly < game.moves.length) {
      const move = game.moves[nextPly];
      if (!move || move.side === targetColor) break;
      const applied = applyHistoricalMove(chess, move);
      if (!applied) break;
      lastPlayedOpponentSan = move.san;
      nextPly += 1;
    }

    chessRef.current = chess;
    setCurrentPly(nextPly);
    setVisiblePlyCount(nextPly);
    setFen(chess.fen());

    if (lastPlayedOpponentSan) {
      playMoveSound(lastPlayedOpponentSan);
    }
  }, [game.moves, game.rootFen, targetColor, playMoveSound]);



  const handleOpenInAnalysis = async () => {
    const baseMainline = game.moves.map((move) => ({
      san: move.san,
      from: move.uci.slice(0, 2),
      to: move.uci.slice(2, 4),
      promotion: move.uci.length === 5 ? move.uci[4] : null,
    }));

    const now = Date.now();
    const snapshot: AnalysisSnapshot = {
      id: Math.random().toString(36).substring(2) + now.toString(36),
      title: `GTM Review: ${lessonTitle} - ${game.targetPlayerName ?? "Game"}`,
      createdAt: now,
      updatedAt: now,
      rootFen: game.rootFen,
      mainlineMoves: baseMainline,
      variationGroups: {},
      annotations: {},
      cursor: { kind: "mainline", ply: reviewPly !== null ? Math.max(0, reviewPly + 1) : Math.max(0, visiblePlyCount) },
      orientation: targetColor,
      engineEnabled: true,
      analysisTargetDepth: 12,
      analysisMoveTimeMs: 1500,
    };

    try {
      await saveAnalysisSnapshot(snapshot);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("analysis-snapshots-updated"));
        window.open(`/analysis-board?snapshot=${snapshot.id}`, "_blank");
      }
    } catch (error) {
      console.error("Failed to save snapshot for analysis board:", error);
    }
  };

  const handleAfter = useCallback(
    (orig: Key, dest: Key) => {
      setRevealArrow(null);
      setTrainingAnalysis(null);
      if (reviewPly !== null) {
        const currentActiveFen = getActiveFen();
        const tempChess = new Chess(currentActiveFen);
        let move;
        try {
          move = tempChess.move({
            from: orig,
            to: dest,
            promotion: "q",
          });
        } catch {
          syncBoard();
          return;
        }
        if (move) {
          const moveUci = `${move.from}${move.to}${move.promotion ?? ""}`;
          setBranchMoves((prev) => [...prev, moveUci]);
          playMoveSound(move.san);
        } else {
          syncBoard();
        }
        return;
      }

      setFeedback(null);

      if (!waitingForTarget || !currentMove || pendingUserGuess) {
        syncBoard();
        return;
      }

      let move;
      try {
        move = chessRef.current.move({
          from: orig,
          to: dest,
          promotion: "q",
        });
      } catch {
        syncBoard();
        return;
      }
      if (!move) {
        syncBoard();
        return;
      }

      playMoveSound(move.san);

      // Keep user's piece on the square, show guess in notation, and wait 0.5s
      const userUci = `${move.from}${move.to}${move.promotion ?? ""}`;
      setPendingUserGuess(move.san);
      setPendingUserMove([move.from as Key, move.to as Key]);
      setFen(chessRef.current.fen());

      window.setTimeout(() => {
        if (isSameGuessTheMoveMove(userUci, currentMove.uci)) {
          setStats((current) => ({ ...current, exact: current.exact + 1 }));
          setRevealArrow(null);
          setFeedback({
            tone: "match",
            title: `Matched ${game.targetPlayerName ?? "the player"}'s move.`,
            detail: `Continuing from ${moveLabel(currentMove)}.`,
          });

          setTrainingAnalysis({
            userMove: { san: move.san, evalStr: PENDING_EVAL },
            gameMove: { san: currentMove.san, evalStr: PENDING_EVAL },
            sfMove: { san: "...", evalStr: PENDING_EVAL },
          });

          const beforeFen = currentMove.beforeFen;

          void analyzePosition(beforeFen, { depth: 12, movetimeMs: 1200, multiPv: 4 }).then((res) => {
            const bestLine = getPrimaryAnalysisLine(res);
            let sfMoveSan = "...";
            let sfMoveEval = MISSING_EVAL;
            if (bestLine && bestLine.bestMoveUci) {
              sfMoveSan = sanForUci(beforeFen, bestLine.bestMoveUci);
              sfMoveEval = formatStockfishEval({
                scoreCp: bestLine.scoreCp,
                mateIn: bestLine.mateIn,
                terminal: false,
              });
            }

            let gameMoveEval = MISSING_EVAL;
            const gameLine = res.multiPv.find((l) => l.bestMoveUci === currentMove.uci);
            if (gameLine) {
              gameMoveEval = formatStockfishEval({
                scoreCp: gameLine.scoreCp,
                mateIn: gameLine.mateIn,
                terminal: false,
              });
              setTrainingAnalysis({
                userMove: { san: move.san, evalStr: gameMoveEval },
                gameMove: { san: currentMove.san, evalStr: gameMoveEval },
                sfMove: { san: sfMoveSan, evalStr: sfMoveEval },
              });
            } else {
              const tempChess = new Chess(beforeFen);
              try {
                const fromSq = currentMove.uci.slice(0, 2);
                const toSq = currentMove.uci.slice(2, 4);
                const promo = currentMove.uci.length === 5 ? currentMove.uci[4] : undefined;
                const applied = tempChess.move({ from: fromSq, to: toSq, promotion: promo });
                if (applied) {
                  const afterFen = tempChess.fen();
                  void analyzePosition(afterFen, { depth: 10, movetimeMs: 650, multiPv: 1 }).then((afterRes) => {
                    gameMoveEval = formatStockfishEval({ scoreCp: afterRes.scoreCp, mateIn: afterRes.mateIn, terminal: false });
                    setTrainingAnalysis({
                      userMove: { san: move.san, evalStr: gameMoveEval },
                      gameMove: { san: currentMove.san, evalStr: gameMoveEval },
                      sfMove: { san: sfMoveSan, evalStr: sfMoveEval },
                    });
                  });
                }
              } catch {}
            }
          });

          window.setTimeout(() => {
            setFeedback(null);
            setPendingUserGuess(null);
            setPendingUserMove(null);
            advanceOpponentMoves(currentMove.ply + 1);
          }, 650);
          return;
        }

        // Incorrect guess: take the piece back
        setPendingUserGuess(null);
        setPendingUserMove(null);
        chessRef.current.load(currentMove.beforeFen);
        setFen(chessRef.current.fen());

        if (mode === "training") {
          setRevealArrow({
            from: currentMove.uci.slice(0, 2),
            to: currentMove.uci.slice(2, 4),
          });
          setFeedback({
            tone: "miss",
            title: "Different move.",
            detail: `You played ${move.san}. The game move was ${moveLabel(currentMove)}.`,
            targetMove: currentMove,
          });
          setStats((current) => ({ ...current, missed: current.missed + 1 }));

          setTrainingAnalysis({
            userMove: { san: move.san, evalStr: PENDING_EVAL },
            gameMove: { san: currentMove.san, evalStr: PENDING_EVAL },
            sfMove: { san: "...", evalStr: PENDING_EVAL },
          });

          const beforeFen = currentMove.beforeFen;
          void analyzePosition(beforeFen, { depth: 12, movetimeMs: 1200, multiPv: 4 }).then((res) => {
            const bestLine = getPrimaryAnalysisLine(res);
            let sfMoveSan = "...";
            let sfMoveEval = MISSING_EVAL;

            if (bestLine && bestLine.bestMoveUci) {
              sfMoveSan = sanForUci(beforeFen, bestLine.bestMoveUci);
              sfMoveEval = formatStockfishEval({
                scoreCp: bestLine.scoreCp,
                mateIn: bestLine.mateIn,
                terminal: false,
              });
            }

            let gameMoveEval = MISSING_EVAL;
            const gameLine = res.multiPv.find((l) => l.bestMoveUci === currentMove.uci);
            if (gameLine) {
              gameMoveEval = formatStockfishEval({
                scoreCp: gameLine.scoreCp,
                mateIn: gameLine.mateIn,
                terminal: false,
              });
            }

            let userMoveEval = MISSING_EVAL;
            const userLine = res.multiPv.find((l) => l.bestMoveUci === userUci);
            if (userLine) {
              userMoveEval = formatStockfishEval({
                scoreCp: userLine.scoreCp,
                mateIn: userLine.mateIn,
                terminal: false,
              });
            }

            const promises: Promise<void>[] = [];

            if (userMoveEval === MISSING_EVAL) {
              const tempChess = new Chess(beforeFen);
              try {
                const applied = tempChess.move({ from: move.from, to: move.to, promotion: move.promotion ?? undefined });
                if (applied) {
                  const afterFen = tempChess.fen();
                  promises.push(
                    analyzePosition(afterFen, { depth: 10, movetimeMs: 650, multiPv: 1 }).then((afterRes) => {
                      userMoveEval = formatStockfishEval({ scoreCp: afterRes.scoreCp, mateIn: afterRes.mateIn, terminal: false });
                    })
                  );
                }
              } catch {}
            }

            if (gameMoveEval === MISSING_EVAL) {
              const tempChess = new Chess(beforeFen);
              try {
                const fromSq = currentMove.uci.slice(0, 2);
                const toSq = currentMove.uci.slice(2, 4);
                const promo = currentMove.uci.length === 5 ? currentMove.uci[4] : undefined;
                const applied = tempChess.move({ from: fromSq, to: toSq, promotion: promo });
                if (applied) {
                  const afterFen = tempChess.fen();
                  promises.push(
                    analyzePosition(afterFen, { depth: 10, movetimeMs: 650, multiPv: 1 }).then((afterRes) => {
                      gameMoveEval = formatStockfishEval({ scoreCp: afterRes.scoreCp, mateIn: afterRes.mateIn, terminal: false });
                    })
                  );
                }
              } catch {}
            }

            Promise.all(promises).finally(() => {
              setTrainingAnalysis({
                userMove: { san: move.san, evalStr: userMoveEval },
                gameMove: { san: currentMove.san, evalStr: gameMoveEval },
                sfMove: { san: sfMoveSan, evalStr: sfMoveEval },
              });
            });
          });
          return;
        }

        // Exact mode mismatch
        setFeedback({
          tone: "miss",
          title: "Not the game move.",
          detail: "Exact Mode keeps the position here. Try again, or reveal the move.",
          targetMove: currentMove,
        });

        setTrainingAnalysis({
          userMove: { san: move.san, evalStr: PENDING_EVAL },
          gameMove: { san: MISSING_EVAL, evalStr: MISSING_EVAL },
          sfMove: { san: MISSING_EVAL, evalStr: MISSING_EVAL },
        });

        const beforeFen = currentMove.beforeFen;
        const tempChess = new Chess(beforeFen);
        try {
          const applied = tempChess.move({ from: move.from, to: move.to, promotion: move.promotion ?? undefined });
          if (applied) {
            const afterFen = tempChess.fen();
            void analyzePosition(afterFen, { depth: 10, movetimeMs: 650, multiPv: 1 }).then((afterRes) => {
              const userMoveEval = formatStockfishEval({ scoreCp: afterRes.scoreCp, mateIn: afterRes.mateIn, terminal: false });
              setTrainingAnalysis({
                userMove: { san: move.san, evalStr: userMoveEval },
                gameMove: { san: MISSING_EVAL, evalStr: MISSING_EVAL },
                sfMove: { san: MISSING_EVAL, evalStr: MISSING_EVAL },
              });
            });
          }
        } catch {}
      }, 500);
    },
    [advanceOpponentMoves, currentMove, game.targetPlayerName, mode, syncBoard, waitingForTarget, reviewPly, getActiveFen, pendingUserGuess, playMoveSound, analyzePosition],
  );

  useEffect(() => {
    handleAfterRef.current = handleAfter;
  }, [handleAfter]);

  useEffect(() => {
    if (!boardRef.current || cgRef.current) return;
    const config: ChessgroundConfig = {
      fen: game.rootFen,
      orientation: targetColor,
      coordinates: true,
      turnColor: chessRef.current.turn() === "w" ? "white" : "black",
      blockTouchScroll: true,
      trustAllEvents: false,
      highlight: { lastMove: true, check: true },
      movable: {
        free: false,
        color: undefined,
        dests: new Map(),
        showDests: true,
        events: {
          after: (orig, dest) => handleAfterRef.current(orig, dest),
        },
      },
      premovable: { enabled: false },
      drawable: STOCKFISH_BEST_MOVE_DRAWABLE,
      draggable: {
        enabled: true,
        distance: 3,
        autoDistance: true,
        showGhost: true,
      },
      selectable: { enabled: true },
    };
    cgRef.current = Chessground(boardRef.current, config);
    advanceOpponentMoves(0);
    syncBoard();
    return () => {
      cgRef.current?.destroy();
      cgRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.rootFen, targetColor]);

  useEffect(() => {
    syncBoard();
  }, [fen, reviewPly, branchMoves, syncBoard]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA") {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setBranchMoves([]);
        setRevealArrow(null);
        if (reviewPly === null) {
          if (visiblePlyCount > 1) {
            setReviewPly(visiblePlyCount - 2);
            const move = game.moves[visiblePlyCount - 2];
            if (move) playMoveSound(move.san);
          } else {
            setReviewPly(-1);
          }
        } else if (reviewPly > -1) {
          setReviewPly(reviewPly - 1);
          const move = game.moves[reviewPly - 1];
          if (move) playMoveSound(move.san);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setBranchMoves([]);
        setRevealArrow(null);
        if (reviewPly !== null) {
          if (reviewPly < visiblePlyCount - 1) {
            setReviewPly(reviewPly + 1);
            const move = game.moves[reviewPly + 1];
            if (move) playMoveSound(move.san);
          } else if (!sessionDone) {
            setReviewPly(null);
            const move = game.moves[visiblePlyCount - 1];
            if (move) playMoveSound(move.san);
          }
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setBranchMoves([]);
        setRevealArrow(null);
        setReviewPly(-1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setBranchMoves([]);
        setRevealArrow(null);
        if (visiblePlyCount > 0) {
          setReviewPly(visiblePlyCount - 1);
          const move = game.moves[visiblePlyCount - 1];
          if (move) playMoveSound(move.san);
        } else {
          setReviewPly(-1);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [reviewPly, visiblePlyCount, playMoveSound, game.moves, sessionDone]);

  const renderNotationTable = () => {
    const isReviewing = reviewPly !== null;
    const totalPliesToShow = (isReviewing || sessionDone) ? visiblePlyCount : (visiblePlyCount + 1);
    const totalMovesToShow = Math.ceil(totalPliesToShow / 2);

    if (totalPliesToShow === 0) {
      return (
        <div className="text-sm text-white/45 pl-1">
          The game line will appear as it is revealed.
        </div>
      );
    }

    const activePly = reviewPly !== null ? reviewPly : (visiblePlyCount - 1);

    return (
      <div className="grid grid-cols-[32px_1fr_1fr] gap-x-2 gap-y-1.5 text-sm">
        {Array.from({ length: totalMovesToShow }, (_, index) => {
          const whiteMove = game.moves[index * 2];
          const blackMove = game.moves[index * 2 + 1];

          const whiteRender = (() => {
            if (!whiteMove) return "";
            if (whiteMove.ply < visiblePlyCount) {
              const isActive = activePly === whiteMove.ply;
              return (
                <button
                  type="button"
                  ref={isActive ? activeMoveRef : undefined}
                  onClick={() => {
                    setBranchMoves([]);
                    setRevealArrow(null);
                    setReviewPly(whiteMove.ply);
                    playMoveSound(whiteMove.san);
                  }}
                  className={`inline-block text-left rounded px-2.5 py-1 text-sm font-semibold transition ${
                    isActive
                      ? "bg-white/15 text-white"
                      : "text-white/70 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {whiteMove.san}
                </button>
              );
            } else if (whiteMove.ply === visiblePlyCount && !isReviewing && !sessionDone) {
              return (
                <span className="inline-block rounded px-2.5 py-1 text-sm font-semibold text-emerald-300 animate-pulse">
                  {pendingUserGuess ?? "?"}
                </span>
              );
            }
            return "";
          })();

          const blackRender = (() => {
            if (!blackMove) return "";
            if (blackMove.ply < visiblePlyCount) {
              const isActive = activePly === blackMove.ply;
              return (
                <button
                  type="button"
                  ref={isActive ? activeMoveRef : undefined}
                  onClick={() => {
                    setBranchMoves([]);
                    setRevealArrow(null);
                    setReviewPly(blackMove.ply);
                    playMoveSound(blackMove.san);
                  }}
                  className={`inline-block text-left rounded px-2.5 py-1 text-sm font-semibold transition ${
                    isActive
                      ? "bg-white/15 text-white"
                      : "text-white/70 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {blackMove.san}
                </button>
              );
            } else if (blackMove.ply === visiblePlyCount && !isReviewing && !sessionDone) {
              return (
                <span className="inline-block rounded px-2.5 py-1 text-sm font-semibold text-emerald-300 animate-pulse">
                  {pendingUserGuess ?? "?"}
                </span>
              );
            }
            return "";
          })();

          return (
            <div key={index} className="contents">
              <div className="flex items-center text-white/35 pl-1">{index + 1}</div>
              <div>{whiteRender}</div>
              <div>{blackRender}</div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderNotationAndControls = () => {
    const isFirstDisabled = visiblePlyCount === 0 || reviewPly === -1;
    const isPrevDisabled = visiblePlyCount === 0 || reviewPly === -1;
    const isNextDisabled =
      visiblePlyCount === 0 ||
      reviewPly === null ||
      (sessionDone && reviewPly === visiblePlyCount - 1);
    const isLastDisabled =
      visiblePlyCount === 0 ||
      reviewPly === null ||
      (sessionDone && reviewPly === visiblePlyCount - 1);

    const btnClass = "flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-transparent text-white/85 transition-colors hover:bg-white/[0.04] disabled:cursor-default disabled:opacity-45";

    const userMoveSan = trainingAnalysis?.userMove.san ?? MISSING_EVAL;
    const userMoveEval = trainingAnalysis?.userMove.evalStr ?? MISSING_EVAL;
    const gameMoveSan = trainingAnalysis?.gameMove.san ?? MISSING_EVAL;
    const gameMoveEval = trainingAnalysis?.gameMove.evalStr ?? MISSING_EVAL;
    const sfMoveSan = trainingAnalysis?.sfMove.san ?? MISSING_EVAL;
    const sfMoveEval = trainingAnalysis?.sfMove.evalStr ?? MISSING_EVAL;

    return (
      <div className="flex flex-col flex-1 min-h-[250px] overflow-hidden">
        {/* Fixed top Stockfish evaluation comparison block in Training Mode wrong guess */}
        {evalsCollapsed ? (
          <div className="mb-4 shrink-0 rounded-xl border border-white/10 bg-black/30 p-2.5 text-xs flex items-center justify-between text-white/50">
            <span>Evaluations hidden</span>
            <button
              type="button"
              onClick={() => setEvalsCollapsed(false)}
              className="text-white/40 hover:text-white transition-colors"
              title="Expand evaluations"
            >
              <Eye className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="mb-4 shrink-0 rounded-xl border border-white/10 bg-black/30 p-3 text-sm flex flex-col gap-2">
            <div className="flex items-center justify-between border-b border-white/5 pb-2 text-[10px] font-black uppercase tracking-[0.14em] text-white/45">
              <span>Evaluations</span>
              <button
                type="button"
                onClick={() => setEvalsCollapsed(true)}
                className="text-white/40 hover:text-white transition-colors"
                title="Collapse evaluations"
              >
                <EyeOff className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-400" />
                <span className="text-white/60">Your move:</span>
                <span className="font-bold text-white">{userMoveSan}</span>
              </div>
              <span className="font-semibold text-red-200">{userMoveEval}</span>
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-400" />
                <span className="text-white/60">{game.targetPlayerName ?? "Player"}&apos;s move:</span>
                <span className="font-bold text-white">{gameMoveSan}</span>
              </div>
              <span className="font-semibold text-blue-200">{gameMoveEval}</span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-white/60">SF best move:</span>
                <span className="font-bold text-white">{sfMoveSan}</span>
              </div>
              <span className="font-semibold text-emerald-200">{sfMoveEval}</span>
            </div>
          </div>
        )}

        {/* Scrollable notation area */}
        <div ref={notationContainerRef} className="flex-1 overflow-y-auto pr-1 relative">
          {renderNotationTable()}
        </div>

        {/* Media navigation controls + Reveal/Continue button */}
        <div className="mt-4 flex items-center justify-between gap-2 pb-2">
          {/* Bottom Left: Navigation controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBranchMoves([]);
                setRevealArrow(null);
                setReviewPly(-1);
              }}
              disabled={isFirstDisabled}
              title="First move"
              className={btnClass}
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setBranchMoves([]);
                setRevealArrow(null);
                let nextPly = -1;
                setReviewPly((p) => {
                  const start = p !== null ? p : (visiblePlyCount - 1);
                  nextPly = start > 0 ? start - 1 : -1;
                  return nextPly;
                });
                if (nextPly >= 0) {
                  const move = game.moves[nextPly];
                  if (move) playMoveSound(move.san);
                }
              }}
              disabled={isPrevDisabled}
              title="Previous move"
              className={btnClass}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setBranchMoves([]);
                setRevealArrow(null);
                let nextPly: number | null = null;
                setReviewPly((p) => {
                  if (p === null) return null;
                  if (p < visiblePlyCount - 1) {
                    nextPly = p + 1;
                    return nextPly;
                  }
                  if (sessionDone) {
                    nextPly = visiblePlyCount - 1;
                    return nextPly;
                  }
                  nextPly = null;
                  return null;
                });
                const soundPly = nextPly === null ? (visiblePlyCount - 1) : nextPly;
                const move = game.moves[soundPly];
                if (move) playMoveSound(move.san);
              }}
              disabled={isNextDisabled}
              title="Next move"
              className={btnClass}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setBranchMoves([]);
                setRevealArrow(null);
                if (sessionDone) {
                  setReviewPly(visiblePlyCount - 1);
                  const move = game.moves[visiblePlyCount - 1];
                  if (move) playMoveSound(move.san);
                } else {
                  setReviewPly(null);
                  const move = game.moves[visiblePlyCount - 1];
                  if (move) playMoveSound(move.san);
                }
              }}
              disabled={isLastDisabled}
              title={sessionDone ? "Last move" : "Last move / guessing mode"}
              className={btnClass}
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>

          {/* Bottom Right: Reveal/Continue button */}
          {feedback?.tone === "miss" && mode === "exact" && (
            <button
              type="button"
              onClick={() => {
                setRevealArrow({
                  from: feedback.targetMove.uci.slice(0, 2),
                  to: feedback.targetMove.uci.slice(2, 4),
                });
              }}
              className="rounded-xl border border-emerald-300/30 bg-emerald-500/10 px-4 py-2 text-sm font-black text-emerald-200 hover:bg-emerald-500/20"
            >
              Reveal
            </button>
          )}
        </div>
      </div>
    );
  };

  const header = {
    puzzleLabel: lessonTitle,
    showDailyReset: false,
    dailyResetInText: "",
    dailySetCountdown: "",
    totalPositions: 0,
    currentIndex: reviewPly !== null ? reviewPly : currentPly,
    sparringPointsLabel: null,
    sparringPointsValue: null,
  };

  const boardStage = {
    boardShellRef,
    boardRef,
    revealBranchMode: branchMoves.length > 0,
    ephemeralNotice: null,
    boardShellStyle,
    revealMode: false,
    analysisEnabled: false,
    analysisBarValue,
    checkmateEvalBarWhitePercent,
    targetLineShineActive: false,
    showResizeHandle,
    isResizing,
    onResizeHandlePointerDown,
    boardAccessory: null,
    mobileBoardAccessory: null,
    mobileBoardAccessoryAfter: null,
  };

  const boardLegendEntries: [{ label: string; color: "white" }, { label: string; color: "black" }] = useMemo(() => {
    const whiteLabel = game.targetSide === "white"
      ? (game.targetPlayerName ?? "White")
      : (game.opponentName ?? "White");
    const blackLabel = game.targetSide === "black"
      ? (game.targetPlayerName ?? "Black")
      : (game.opponentName ?? "Black");
    return [
      { label: whiteLabel, color: "white" as const },
      { label: blackLabel, color: "black" as const },
    ];
  }, [game]);

  const boardToolbar = {
    boardLegendEntries,
    revealMode: reviewPly !== null,
    saveMenuRef,
    saveMenuPanelRef,
    saveSnapshotPending: false,
    onSaveRevealToAnalysis: () => undefined,
    saveScope: "position" as const,
    onToggleSaveMenu: () => undefined,
    saveMenuOpen: false,
    saveMenuPosition: null,
    onSelectSaveScope: () => undefined,
    savingText: "",
    savePositionShortText: "",
    saveFullGameShortText: "",
    saveStartPositionText: "",
    saveFullGameText: "",
    openSaveOptionsText: "",
    saveOptionStartPositionText: "",
    saveOptionFullGameText: "",
    onFlipBoard: () => setBoardFlipped((f) => !f),
    boardFlipped,
    normalBoardText: "Normal Board",
    flipBoardText: "Flip Board",
    showSaveControls: false,
  };

  const phase = sessionDone
    ? ("summary" as const)
    : reviewPly !== null
      ? ("reveal" as const)
      : ("play" as const);

  const playContent = (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden text-white">
      {renderNotationAndControls()}
    </div>
  );

  const revealContent = (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden text-white">
      {renderNotationAndControls()}
    </div>
  );

  const summaryContent = (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden text-white">
      <h1 className="text-2xl font-black text-white">
        Game complete
      </h1>
      <p className="mt-1 text-sm leading-5 text-white/65">
        Final result: {game.result ?? "unknown"}.
      </p>

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleOpenInAnalysis}
          className="w-full rounded-xl border border-emerald-300/40 bg-emerald-400/20 px-4 py-2.5 text-sm font-black text-white hover:bg-emerald-400/30"
        >
          Open in Analysis Board
        </button>
        <button
          type="button"
          onClick={onExit}
          className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-black text-white hover:bg-emerald-400"
        >
          Choose another lesson
        </button>
      </div>

      <div className="mt-4 flex-1 flex flex-col min-h-0 overflow-hidden">
        {renderNotationAndControls()}
      </div>
    </div>
  );

  return (
    <DecisionTrainingSessionView
      header={header}
      boardStage={boardStage}
      boardToolbar={boardToolbar}
      phase={phase}
      playContent={playContent}
      revealContent={revealContent}
      summaryContent={summaryContent}
      sidePanelRef={sidePanelRef}
    />
  );
}

export function TraditionalGtmClient() {
  const [mode, setMode] = useState<GuessTheMoveMode>("training");
  const [unlockedLessons, setUnlockedLessons] = useState<GuessTheMoveUnlockedLesson[] | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [loadingGame, setLoadingGame] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeGame, setActiveGame] = useState<GuessTheMoveCandidateGame | null>(null);
  const brief = useModeBriefDisclosure("Guess The Move");

  useEffect(() => {
    const progress = readTrainingPathProgress();
    const lessons = resolveGuessTheMoveUnlockedLessons(progress);
    setUnlockedLessons(lessons);

    // Restore from localStorage
    const savedLessonId = typeof window !== "undefined" ? localStorage.getItem("gtm:selected-lesson-id") : null;
    const exists = lessons.some((l) => l.lessonId === savedLessonId);
    setSelectedLessonId(exists && savedLessonId ? savedLessonId : (lessons[lessons.length - 1]?.lessonId ?? null));

    const savedMode = typeof window !== "undefined" ? localStorage.getItem("gtm:selected-mode") : null;
    if (savedMode === "training" || savedMode === "exact") {
      setMode(savedMode as GuessTheMoveMode);
    }
  }, []);

  const handleSetMode = (newMode: GuessTheMoveMode) => {
    setMode(newMode);
    if (typeof window !== "undefined") {
      localStorage.setItem("gtm:selected-mode", newMode);
    }
  };

  const handleSelectLessonId = (lessonId: string) => {
    setSelectedLessonId(lessonId);
    if (typeof window !== "undefined") {
      localStorage.setItem("gtm:selected-lesson-id", lessonId);
    }
  };

  const groupedLessons = useMemo(
    () => groupUnlockedLessons(unlockedLessons ?? []),
    [unlockedLessons],
  );
  const selectedLesson = unlockedLessons?.find((lesson) => lesson.lessonId === selectedLessonId) ?? null;

  const startSession = useCallback(async () => {
    if (!selectedLesson) return;
    setLoadingGame(true);
    setLoadError(null);
    try {
      const response = await fetch(
        `/api/guess-the-move/lesson?lessonId=${encodeURIComponent(selectedLesson.lessonId)}&seed=${Date.now()}`,
      );
      const payload = (await response.json()) as LessonGamesResponse;
      if (!response.ok || "error" in payload) {
        throw new Error("error" in payload ? payload.error : "Could not load a game.");
      }
      const game = pickGame(payload.games);
      if (!game) {
        throw new Error("This lesson has no playable full games yet.");
      }
      setActiveGame(game);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load a game.");
    } finally {
      setLoadingGame(false);
    }
  }, [selectedLesson]);

  if (activeGame && selectedLesson) {
    return (
      <TraditionalGtmSession
        key={activeGame.id}
        game={activeGame}
        mode={mode}
        lessonTitle={selectedLesson.lessonTitle}
        onExit={() => {
          setActiveGame(null);
        }}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-2 py-4 sm:px-4 sm:gap-6 lg:py-8 text-white">
      <header className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[2.45rem] font-black leading-none tracking-tight sm:text-6xl">
              Guess The Move
            </h1>
            <ModeBriefRestoreBubble
              title="Traditional Guess The Move"
              dismissed={brief.dismissed}
              onRestore={brief.restore}
              className="mt-1"
            />
          </div>
        </div>
        <ModeBrief
          title="Traditional Guess The Move"
          dismissed={brief.dismissed}
          onDismiss={brief.dismiss}
          showRestoreBubble={false}
          collapsedClassName="-my-5"
        >
          Replay master games from move one. Pick an unlocked Mastery Path lesson, choose a mode, and guess the historical player&apos;s moves from the start of the game. Locked path content stays hidden here.
        </ModeBrief>
      </header>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[1fr_360px]">
        {/* Left Column: Lesson selection */}
        <div className="min-w-0 overflow-hidden rounded-[1.4rem] border border-white/15 bg-[#071012] p-5 shadow-[0_24px_90px_rgba(0,0,0,0.35)] sm:p-6">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-white/5 pb-5">
            <div>
              <div className="text-xs font-black uppercase tracking-[0.2em] text-emerald-400/80">
                Mastery Path games
              </div>
              <h2 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
                Pick a lesson
              </h2>
            </div>
            <Link
              href="/dashboard"
              className="text-sm font-semibold text-emerald-400 transition-colors hover:text-emerald-300"
            >
              Unlock more on Mastery Path →
            </Link>
          </div>

          {unlockedLessons === null ? (
            <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-sm text-white/45">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-400" />
              Loading unlocked lessons...
            </div>
          ) : unlockedLessons.length === 0 ? (
            <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-center p-6">
              <div>
                <p className="text-lg font-semibold text-white/80">No Mastery Path lesson is available yet.</p>
                <p className="mt-2 text-sm text-white/45">
                  Start from Mastery Path first, then come back here to replay your games.
                </p>
              </div>
            </div>
          ) : (
            <div className="max-h-[600px] space-y-6 overflow-y-auto pr-1 select-scrollbar">
              {groupedLessons.map((group) => {
                return (
                  <div key={group.unitId} className="group/unit border border-white/[0.06] bg-[#0c1214]/40 hover:bg-[#0c1214]/80 rounded-2xl p-5 hover:border-white/[0.1] transition-all duration-300 relative overflow-hidden shadow-lg shadow-black/25">
                    <div className="mb-4 flex items-center gap-2">
                      <div className="flex items-center gap-2 text-base font-black uppercase tracking-[0.12em] text-emerald-400 sm:text-lg">
                        <Target size={12} className="text-emerald-400/80" />
                        {group.unitTitle}
                      </div>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {group.lessons.map((lesson) => {
                        const selected = selectedLessonId === lesson.lessonId;
                        return (
                          <button
                            key={lesson.lessonId}
                            type="button"
                            onClick={() => handleSelectLessonId(lesson.lessonId)}
                            className={`group/lesson flex items-center justify-between rounded-xl border p-4 text-left transition-all duration-300 ${
                              selected
                                ? "border-emerald-500/50 bg-emerald-500/[0.08] shadow-[0_0_20px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/20"
                                : "border-white/[0.06] bg-white/[0.015] hover:border-white/15 hover:bg-white/[0.035]"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`p-1.5 rounded-lg border transition-all duration-300 shrink-0 ${
                                selected
                                  ? "border-emerald-400/30 bg-emerald-500/20 text-emerald-400"
                                  : "border-white/5 bg-white/5 text-white/40 group-hover/lesson:text-white/70"
                              }`}>
                                <BookOpen size={13} />
                              </div>
                              <span className="font-bold text-white text-xs sm:text-sm tracking-wide transition-colors group-hover/lesson:text-white truncate">
                                {lesson.lessonTitle}
                              </span>
                            </div>
                            {lesson.isCurrent && (
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="flex items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[8px] font-black uppercase tracking-[0.14em] text-amber-400">
                                  <Sparkles size={8} className="animate-pulse" />
                                  Current
                                </span>
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Setup options and action */}
        <aside className="flex flex-col gap-6 rounded-[1.4rem] border border-white/15 bg-[#101314] p-5 shadow-[0_24px_90px_rgba(0,0,0,0.4)] sm:p-6">
          <div className="space-y-6">
            <div>
              <div className="mb-3 text-lg uppercase tracking-wide text-white/55">
                Choose mode
              </div>
              <div className="flex flex-col gap-3">
                {MODES.map((item) => {
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSetMode(item.id)}
                      className={`group/mode flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-300 relative overflow-hidden ${
                        active
                          ? "border-emerald-500/50 bg-emerald-500/[0.08] shadow-[0_0_20px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/20"
                          : "border-white/[0.06] bg-white/[0.015] hover:border-white/15 hover:bg-white/[0.035]"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-2">
                          <div className={`p-1 rounded-md border transition-all ${
                            active ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-400" : "border-white/5 bg-white/5 text-white/40"
                          }`}>
                            <Target size={12} />
                          </div>
                          <span className="text-xs font-black uppercase tracking-wider text-white">{item.title}</span>
                        </div>
                        <span className={`text-[8px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded-full border ${
                          active
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                            : "border-white/10 bg-white/5 text-white/40"
                        }`}>
                          {item.eyebrow}
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-white/55 leading-relaxed font-medium transition-colors group-hover/mode:text-white/70">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <hr className="border-white/[0.05]" />

            <div>
              <div className="mb-2 text-lg uppercase tracking-wide text-white/55">
                Current Setup
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.01] p-4 text-xs space-y-3">
                <div>
                  <span className="text-white/40 font-bold uppercase tracking-wider text-[9px] block">Selected Lesson</span>
                  <span className="font-bold text-white text-sm mt-0.5 block truncate">
                    {selectedLesson?.lessonTitle ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-white/40 font-bold uppercase tracking-wider text-[9px] block">Play Mode</span>
                  <span className="font-bold text-emerald-400 text-sm mt-0.5 block">
                    {mode === "training" ? "Training Mode" : "Exact Mode"}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                disabled={!selectedLesson || loadingGame}
                onClick={() => void startSession()}
                className="flex h-16 w-full items-center justify-center rounded-lg bg-amber-400 text-lg font-black text-black shadow-[0_8px_0_rgba(180,83,9,0.35)] transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none"
              >
                {loadingGame ? "Loading..." : "Start guessing"}
              </button>
              {loadError && (
                <p className="mt-2 text-center text-xs font-semibold text-red-400">
                  {loadError}
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
