import { describe, expect, it, vi } from "vitest";

import { LruCache } from "@/lib/lru-cache";
import {
  AnalysisCancelledError,
  buildQuickPlayReviewLineScoringCacheKey,
  runQuickPlayReviewAnalysis,
} from "@/lib/quick-play-review-analysis";
import { createStockfishReliabilityDiagnostics } from "@/lib/stockfish-reliability";
import type { AnalysisResult } from "@/lib/quick-play-stockfish";

function createAnalysisResult(overrides?: Partial<AnalysisResult>): AnalysisResult {
  return {
    bestMoveUci: null,
    scoreCp: null,
    mateIn: null,
    depthReached: 18,
    multiPv: [],
    searchId: "test-search",
    completionReason: "bestmove",
    ownerMatched: true,
    diagnostics: createStockfishReliabilityDiagnostics(),
    ...overrides,
  };
}

describe("quick-play-review-analysis", () => {
  it("builds distinct cache keys across search modes", () => {
    const baseParams = {
      playerColor: "white" as const,
      baseFen: "8/8/8/8/8/8/8/8 w - - 0 1",
      moves: [{ from: "e2", to: "e4", promotion: null }],
      masterMovesUci: ["e2e4"],
    };

    const interactiveKey = buildQuickPlayReviewLineScoringCacheKey(baseParams);
    const summaryKey = buildQuickPlayReviewLineScoringCacheKey({
      ...baseParams,
      searchMode: "summary",
    });

    expect(interactiveKey).not.toBe(summaryKey);
  });

  it("builds distinct cache keys across review settings", () => {
    const baseParams = {
      playerColor: "white" as const,
      baseFen: "8/8/8/8/8/8/8/8 w - - 0 1",
      moves: [{ from: "e2", to: "e4", promotion: null }],
      masterMovesUci: ["e2e4"],
      searchMode: "summary" as const,
    };

    const fastKey = buildQuickPlayReviewLineScoringCacheKey({
      ...baseParams,
      depth: 14,
      movetimeMs: 500,
    });
    const deepKey = buildQuickPlayReviewLineScoringCacheKey({
      ...baseParams,
      depth: 20,
      movetimeMs: 900,
    });

    expect(fastKey).not.toBe(deepKey);
  });

  it("retries once and then caches the finished result", async () => {
    const analyze = vi
      .fn<Parameters<typeof runQuickPlayReviewAnalysis>[0]["analyze"]>()
      .mockResolvedValueOnce(createAnalysisResult({ scoreCp: null, searchId: "first" }))
      .mockResolvedValueOnce(createAnalysisResult({ scoreCp: 42, searchId: "second" }));
    const cache = new LruCache<string, AnalysisResult>(4);

    const result = await runQuickPlayReviewAnalysis({
      analyze,
      fen: "test-fen",
      depth: 18,
      movetimeMs: 1500,
      fallbackDepth: 20,
      fallbackMoveTimeMs: 2400,
      cache,
    });

    expect(result.scoreCp).toBe(42);
    expect(analyze).toHaveBeenCalledTimes(2);

    const cachedResult = await runQuickPlayReviewAnalysis({
      analyze,
      fen: "test-fen",
      depth: 18,
      movetimeMs: 1500,
      fallbackDepth: 20,
      fallbackMoveTimeMs: 2400,
      cache,
    });

    expect(cachedResult).toBe(result);
    expect(analyze).toHaveBeenCalledTimes(2);
  });

  it("throws on abort by default", async () => {
    const abortController = new AbortController();
    abortController.abort();

    await expect(
      runQuickPlayReviewAnalysis({
        analyze: vi.fn(),
        fen: "test-fen",
        depth: 18,
        movetimeMs: 1500,
        fallbackDepth: 20,
        fallbackMoveTimeMs: 2400,
        signal: abortController.signal,
      }),
    ).rejects.toBeInstanceOf(AnalysisCancelledError);
  });

  it("returns an aborted snapshot when configured not to throw", async () => {
    const abortController = new AbortController();
    abortController.abort();

    const result = await runQuickPlayReviewAnalysis({
      analyze: vi.fn(),
      fen: "test-fen",
      depth: 18,
      movetimeMs: 1500,
      fallbackDepth: 20,
      fallbackMoveTimeMs: 2400,
      signal: abortController.signal,
      abortBehavior: "return_result",
      abortedSearchId: "quick-play-aborted-test",
    });

    expect(result.completionReason).toBe("aborted");
    expect(result.searchId).toBe("quick-play-aborted-test");
    expect(result.ownerMatched).toBe(true);
  });
});
