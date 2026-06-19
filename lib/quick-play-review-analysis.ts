import { LruCache } from "@/lib/lru-cache";
import { type PlayerColor } from "@/lib/position-row";
import { toUci } from "@/lib/quick-play-feedback";
import {
  createStockfishReliabilityDiagnostics,
} from "@/lib/stockfish-reliability";
import {
  type AnalysisResult,
  type AnalysisSearchMode,
} from "@/lib/quick-play-stockfish";
import { stableHash } from "@/lib/variation-id";

export type ReviewLineMove = {
  from: string;
  to: string;
  promotion?: string | null;
};

export type ReviewAnalyze = (
  fen: string,
  options?: {
    depth?: number;
    movetimeMs?: number;
    multiPv?: number;
    signal?: AbortSignal;
    searchMode?: AnalysisSearchMode;
  },
) => Promise<AnalysisResult>;

type AbortBehavior = "throw" | "return_result";

export class AnalysisCancelledError extends Error {
  constructor() {
    super("Analysis cancelled.");
    this.name = "AnalysisCancelledError";
  }
}

export function isAnalysisCancelledError(error: unknown): boolean {
  return error instanceof AnalysisCancelledError;
}

export function buildQuickPlayReviewLineScoringCacheKey(params: {
  playerColor: PlayerColor;
  baseFen: string;
  moves: ReviewLineMove[];
  masterMovesUci: string[];
  searchMode?: AnalysisSearchMode;
  depth?: number;
  movetimeMs?: number;
}): string {
  const serializedMoves = params.moves.map((move) => toUci(move)).join(",");
  const serializedMaster = params.masterMovesUci.slice(0, params.moves.length).join(",");
  const searchMode = params.searchMode ?? "interactive";
  const depth = params.depth ?? "default";
  const movetimeMs = params.movetimeMs ?? "default";
  return `review_${stableHash(
    `${params.playerColor}|${params.baseFen}|${serializedMoves}|${serializedMaster}|mode:${searchMode}|d:${depth}|t:${movetimeMs}`,
  )}`;
}

function createAbortedAnalysisResult(searchId: string): AnalysisResult {
  return {
    bestMoveUci: null,
    scoreCp: null,
    mateIn: null,
    depthReached: 0,
    multiPv: [],
    searchId,
    completionReason: "aborted",
    ownerMatched: true,
    diagnostics: createStockfishReliabilityDiagnostics(),
  };
}

function resolveAbort(params: {
  signal?: AbortSignal;
  behavior: AbortBehavior;
  searchId: string;
}): AnalysisResult | null {
  if (!params.signal?.aborted) return null;
  if (params.behavior === "return_result") {
    return createAbortedAnalysisResult(params.searchId);
  }
  throw new AnalysisCancelledError();
}

export async function runQuickPlayReviewAnalysis(params: {
  analyze: ReviewAnalyze;
  fen: string;
  depth: number;
  movetimeMs: number;
  fallbackDepth: number;
  fallbackMoveTimeMs: number;
  multiPv?: number;
  signal?: AbortSignal;
  searchMode?: AnalysisSearchMode;
  cache?: LruCache<string, AnalysisResult>;
  abortBehavior?: AbortBehavior;
  abortedSearchId?: string;
}): Promise<AnalysisResult> {
  const searchMode = params.searchMode ?? "summary";
  const multiPv = params.multiPv ?? 1;
  const abortBehavior = params.abortBehavior ?? "throw";
  const abortedSearchId = params.abortedSearchId ?? "quick_play_aborted";

  const abortedBeforeStart = resolveAbort({
    signal: params.signal,
    behavior: abortBehavior,
    searchId: abortedSearchId,
  });
  if (abortedBeforeStart) return abortedBeforeStart;

  const cacheKey = `${params.fen}|d${params.depth}|t${params.movetimeMs}|m${multiPv}|mode:${searchMode}`;
  const cached = params.cache?.get(cacheKey);
  if (cached) return cached;

  const first = await params.analyze(params.fen, {
    depth: params.depth,
    movetimeMs: params.movetimeMs,
    multiPv,
    searchMode,
    signal: params.signal,
  });

  const abortedAfterFirst = resolveAbort({
    signal: params.signal,
    behavior: abortBehavior,
    searchId: abortedSearchId,
  });
  if (abortedAfterFirst) return abortedAfterFirst;

  const result =
    first.scoreCp !== null
      ? first
      : await params.analyze(params.fen, {
          depth: params.fallbackDepth,
          movetimeMs: params.fallbackMoveTimeMs,
          multiPv,
          searchMode,
          signal: params.signal,
        });

  const abortedAfterRetry = resolveAbort({
    signal: params.signal,
    behavior: abortBehavior,
    searchId: abortedSearchId,
  });
  if (abortedAfterRetry) return abortedAfterRetry;

  params.cache?.set(cacheKey, result);
  return result;
}
