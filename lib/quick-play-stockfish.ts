"use client";

import { useCallback, useEffect, useRef } from "react";
import type { MutableRefObject } from "react";

import { parseDepth } from "@/lib/chess-analysis-primitives";
import {
  buildLegalUciSetForFen,
  isUciLegalForFen,
  parseBestMove,
} from "@/lib/chess-engine-helpers";
import { parseEngineScoreLine } from "@/lib/engine-score";
import {
  mateToWhitePerspective,
  scoreToWhitePerspective,
} from "@/lib/eval-orientation";
import { defaultAnalysisEngineSettings } from "@/lib/analysis-engine-settings";
import {
  sortStockfishMultiPvLines,
  type StockfishMultiPvLine,
} from "@/lib/stockfish-insight";
import {
  resolveSearchTimeoutMs,
  shouldEarlyStopFromMate,
} from "@/lib/stockfish-policy";
import {
  cloneStockfishReliabilityDiagnostics,
  createSearchRequestMeta,
  createStockfishReliabilityDiagnostics,
  incrementStockfishDiagnostic,
  type StockfishCompletionReason,
  type StockfishQueuePriority,
  type StockfishReliabilityDiagnostics,
} from "@/lib/stockfish-reliability";
import { stopAndDrainStockfishSearch } from "@/lib/stockfish-search-drain";
import {
  createManagedStockfishWorker,
  enqueueStockfishTask,
  type ManagedStockfishWorker,
} from "@/lib/stockfish-queue";
import { STOCKFISH_WORKER_URL } from "@/lib/stockfish-runtime";
import {
  enqueueGlobalStockfishTask,
  getGlobalStockfishManager,
  releaseGlobalStockfishManager,
} from "@/lib/stockfish-singleton";

export type AnalysisResult = {
  bestMoveUci: string | null;
  scoreCp: number | null;
  mateIn: number | null;
  depthReached: number;
  multiPv: StockfishMultiPvLine[];
  searchId: string;
  completionReason: StockfishCompletionReason;
  ownerMatched: boolean;
  diagnostics: StockfishReliabilityDiagnostics;
};

export type AnalysisProgressSnapshot = {
  depth: number;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  multiPv: StockfishMultiPvLine[];
};

export type AnalysisSearchMode = "interactive" | "summary";

type AnalyzeOptions = {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  signal?: AbortSignal;
  onDepth?: (depth: number) => void;
  onInfo?: (snapshot: AnalysisProgressSnapshot) => void;
  searchMode?: AnalysisSearchMode;
  priority?: StockfishQueuePriority;
  isolated?: boolean;
};

function createEmptyAnalysisResult(params: {
  searchId: string;
  completionReason: StockfishCompletionReason;
  ownerMatched: boolean;
  diagnostics: StockfishReliabilityDiagnostics;
}): AnalysisResult {
  return {
    bestMoveUci: null,
    scoreCp: null,
    mateIn: null,
    depthReached: 0,
    multiPv: [],
    searchId: params.searchId,
    completionReason: params.completionReason,
    ownerMatched: params.ownerMatched,
    diagnostics: cloneStockfishReliabilityDiagnostics(params.diagnostics),
  };
}

export function useQuickPlayStockfish() {
  const managerRef = useRef<ReturnType<typeof getGlobalStockfishManager> | null>(null);
  const isolatedManagerRef = useRef<ManagedStockfishWorker | null>(null);
  const isolatedQueueRef = useRef<{ current: Promise<unknown> }>({ current: Promise.resolve() });
  const activeSearchIdRef = useRef<string | null>(null);
  const isolatedActiveSearchIdRef = useRef<string | null>(null);

  useEffect(() => {
    const manager = getGlobalStockfishManager("quick_play");
    managerRef.current = manager;

    return () => {
      releaseGlobalStockfishManager("quick_play");
      managerRef.current = null;
      isolatedManagerRef.current?.dispose();
      isolatedManagerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      // Re-ping the worker after tab switches so it is ready for the next request.
      managerRef.current?.requestReady();
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      managerRef.current?.requestReady();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  const analyze = useCallback((fen: string, options?: AnalyzeOptions) => {
    const depth = options?.depth ?? defaultAnalysisEngineSettings.depth;
    const requestedMoveTimeMs =
      options?.movetimeMs ?? defaultAnalysisEngineSettings.moveTimeMs;
    const multiPv = Math.max(1, Math.min(4, Math.round(options?.multiPv ?? 1)));
    const signal = options?.signal;
    const onDepth = options?.onDepth;
    const onInfo = options?.onInfo;
    const searchMode = options?.searchMode ?? "interactive";
    const isSummarySearch = searchMode === "summary";
    const priority = options?.priority ?? (isSummarySearch ? "normal" : "high");
    const isolated = options?.isolated ?? false;
    const movetimeMs = isSummarySearch
      ? requestedMoveTimeMs
      : Math.max(500, Math.min(3000, requestedMoveTimeMs));
    const legalMovesForFen = buildLegalUciSetForFen(fen);
    const requestMeta = createSearchRequestMeta({
      channel: "quick_play",
      fen,
      mode: isSummarySearch ? "summary" : "interactive",
    });
    const diagnostics = createStockfishReliabilityDiagnostics();
    const getIsolatedManager = () => {
      if (!isolatedManagerRef.current) {
        isolatedManagerRef.current = createManagedStockfishWorker({
          workerUrl: STOCKFISH_WORKER_URL,
          threads: 1,
          hashSizeMb: 8,
        });
      }
      return isolatedManagerRef.current;
    };
    const runSearch = (
      manager: ManagedStockfishWorker | null,
      activeSearchRef: MutableRefObject<string | null>,
    ): Promise<AnalysisResult> =>
      new Promise((resolve) => {
        const engine = manager?.getWorker() ?? null;
        if (!engine) {
          resolve(
            createEmptyAnalysisResult({
              searchId: requestMeta.searchId,
              completionReason: "no_worker",
              ownerMatched: false,
              diagnostics,
            }),
          );
          return;
        }
        if (signal?.aborted) {
          resolve(
            createEmptyAnalysisResult({
              searchId: requestMeta.searchId,
              completionReason: "aborted",
              ownerMatched: true,
              diagnostics,
            }),
          );
          return;
        }

        activeSearchRef.current = requestMeta.searchId;
        let latestScore: number | null = null;
        let latestMateIn: number | null = null;
        let latestDepth = 0;
        let sawCurrentFenInfo = false;
        const multiPvInfo = new Map<number, StockfishMultiPvLine>();
        let settled = false;
        let draining = false;
        const timeoutMs = isSummarySearch
          ? Math.min(16_000, Math.max(6_000, resolveSearchTimeoutMs(movetimeMs) + 4_000))
          : resolveSearchTimeoutMs(movetimeMs);

        const resolveSnapshot = (
          completionReason: StockfishCompletionReason,
          ownerMatched: boolean,
        ): AnalysisResult => {
          const multipvLines = sortStockfishMultiPvLines([...multiPvInfo.values()]);
          const primaryScore =
            multipvLines[0]?.scoreCp ?? scoreToWhitePerspective(latestScore, fen);
          return {
            bestMoveUci: null,
            scoreCp: primaryScore,
            mateIn: mateToWhitePerspective(latestMateIn, fen),
            depthReached: latestDepth,
            multiPv: multipvLines,
            searchId: requestMeta.searchId,
            completionReason,
            ownerMatched,
            diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
          };
        };

        const handleAbort = () => {
          if (settled || draining) return;
          draining = true;
          void stopAndDrainStockfishSearch(engine, {
            mode: isSummarySearch ? "summary" : "interactive",
            strictReady: isSummarySearch,
            diagnostics,
          }).finally(() => {
            settle(resolveSnapshot("aborted", true));
          });
        };

        const cleanup = () => {
          engine.removeEventListener("message", handleMessage);
          clearTimeout(timeoutId);
          signal?.removeEventListener("abort", handleAbort);
          if (activeSearchRef.current === requestMeta.searchId) {
            activeSearchRef.current = null;
          }
        };
        const settle = (result: AnalysisResult) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(result);
        };
        const handleMessage = (event: MessageEvent) => {
          if (draining) return;
          if (activeSearchRef.current !== requestMeta.searchId) {
            incrementStockfishDiagnostic(diagnostics, "staleLineRejectCount");
            return;
          }
          const line = typeof event.data === "string" ? event.data : "";
          const parsedScore = parseEngineScoreLine(line);
          const score = parsedScore?.normalizedCp ?? null;
          const parsedPvMove = parsedScore?.pvFirstMoveUci ?? null;
          const scoreBelongsToFen =
            parsedScore !== null &&
            (legalMovesForFen.size === 0
              ? parsedPvMove === null
              : isUciLegalForFen(parsedPvMove, legalMovesForFen));
          if (parsedScore && !scoreBelongsToFen) {
            incrementStockfishDiagnostic(diagnostics, "staleLineRejectCount");
          }
          if (scoreBelongsToFen && score !== null && parsedScore) {
            sawCurrentFenInfo = true;
            const lineMultiPv = parsedScore.multiPv ?? 1;
            const scoreWhite = scoreToWhitePerspective(score, fen);
            const pvMove = parsedScore.pvFirstMoveUci;
            multiPvInfo.set(lineMultiPv, {
              multipv: lineMultiPv,
              scoreCp: scoreWhite,
              mateIn:
                parsedScore.source === "mate"
                  ? mateToWhitePerspective(parsedScore.mateIn, fen)
                  : null,
              bestMoveUci: pvMove,
              pvUci: parsedScore.pvUci,
            });
            if (lineMultiPv === 1) {
              latestScore = score;
              if (parsedScore.source === "mate") {
                latestMateIn = parsedScore.mateIn;
              } else if (latestMateIn !== null && Math.abs(score) < 1000) {
                latestMateIn = null;
              }
            }
          }
          const parsedDepth = parsedScore?.depth ?? parseDepth(line);
          if (parsedDepth !== null && parsedDepth > latestDepth && scoreBelongsToFen) {
            latestDepth = parsedDepth;
            onDepth?.(parsedDepth);
            const primaryPv = multiPvInfo.get(1);
            const primaryScore =
              primaryPv?.scoreCp ?? scoreToWhitePerspective(latestScore, fen);
            const primaryBestMove = primaryPv?.bestMoveUci ?? parsedPvMove;
            const mateWhite = mateToWhitePerspective(latestMateIn, fen);
            if (primaryScore !== null || mateWhite !== null) {
              onInfo?.({
                depth: parsedDepth,
                scoreCp: primaryScore,
                mateIn: mateWhite,
                bestMoveUci: primaryBestMove,
                multiPv: sortStockfishMultiPvLines([...multiPvInfo.values()]),
              });
            }
            if (!isSummarySearch && shouldEarlyStopFromMate(latestMateIn, latestDepth)) {
              try {
                engine.postMessage("stop");
              } catch {
                // ignore stop failures
              }
            }
          }
          const bestMove = parseBestMove(line);
          if (bestMove) {
            if (!sawCurrentFenInfo || !isUciLegalForFen(bestMove, legalMovesForFen)) {
              incrementStockfishDiagnostic(diagnostics, "staleLineRejectCount");
              return;
            }
            const multipvLines = sortStockfishMultiPvLines([...multiPvInfo.values()]);
            const primaryScore =
              multipvLines[0]?.scoreCp ?? scoreToWhitePerspective(latestScore, fen);
            settle({
              bestMoveUci: bestMove,
              scoreCp: primaryScore,
              mateIn: mateToWhitePerspective(latestMateIn, fen),
              depthReached: latestDepth,
              multiPv: multipvLines,
              searchId: requestMeta.searchId,
              completionReason: "bestmove",
              ownerMatched: true,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            });
          }
        };
        const timeoutId = setTimeout(() => {
          // Ensure a hung search cannot block the queue indefinitely.
          if (settled || draining) return;
          draining = true;
          incrementStockfishDiagnostic(diagnostics, "timeoutFallbackCount");
          void stopAndDrainStockfishSearch(engine, {
            mode: isSummarySearch ? "summary" : "interactive",
            strictReady: isSummarySearch,
            diagnostics,
          }).finally(() => {
            settle(resolveSnapshot("timeout", true));
          });
        }, timeoutMs);

        signal?.addEventListener("abort", handleAbort, { once: true });
        engine.addEventListener("message", handleMessage);

        const startSearch = async () => {
          try {
            if (isSummarySearch) {
              await stopAndDrainStockfishSearch(engine, {
                mode: "summary",
                strictReady: true,
                timeoutMs: 900,
                diagnostics,
              });
              if (settled || draining || signal?.aborted) {
                settle(resolveSnapshot("aborted", true));
                return;
              }
              engine.postMessage("ucinewgame");
              engine.postMessage("setoption name Clear Hash");
              await stopAndDrainStockfishSearch(engine, {
                mode: "summary",
                strictReady: true,
                timeoutMs: 1_200,
                diagnostics,
              });
              if (settled || draining || signal?.aborted) {
                settle(resolveSnapshot("aborted", true));
                return;
              }
            }

            engine.postMessage("setoption name UCI_LimitStrength value false");
            engine.postMessage("setoption name Skill Level value 20");
            engine.postMessage(`setoption name MultiPV value ${multiPv}`);
            engine.postMessage(`position fen ${fen}`);
            if (isSummarySearch) {
              engine.postMessage(`go depth ${depth}`);
            } else {
              engine.postMessage(`go depth ${depth} movetime ${movetimeMs}`);
            }
          } catch {
            if (!settled) {
              settle(resolveSnapshot("error", false));
            }
          }
        };

        void startSearch();
      });

    if (isolated) {
      return enqueueStockfishTask(isolatedQueueRef.current, () => {
        if (signal?.aborted) {
          return Promise.resolve(
            createEmptyAnalysisResult({
              searchId: requestMeta.searchId,
              completionReason: "aborted",
              ownerMatched: true,
              diagnostics,
            }),
          );
        }
        return runSearch(getIsolatedManager(), isolatedActiveSearchIdRef);
      });
    }

    return enqueueGlobalStockfishTask(
      async () => {
        try {
          return await runSearch(managerRef.current, activeSearchIdRef);
        } catch {
          incrementStockfishDiagnostic(diagnostics, "restartCount");
          managerRef.current?.restart();
          activeSearchIdRef.current = null;
          return createEmptyAnalysisResult({
            searchId: requestMeta.searchId,
            completionReason: "error",
            ownerMatched: false,
            diagnostics,
          });
        }
      },
      {
        channel: "quick_play",
        priority,
        requestMeta,
      },
    );
  }, []);

  return { analyze };
}
