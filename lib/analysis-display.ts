export type AnalysisDisplayFrameLike = {
  fen: string;
  scoreCp?: number | null;
  depth?: number | null;
  mateIn?: number | null;
};

export type AnalysisFallbackSnapshotLike = {
  fen: string;
  score?: number | null;
  depth?: number | null;
  mateIn?: number | null;
};

export function resolveTransientAnalysisFallback<T extends { fen: string }>(params: {
  fallback: T | null;
  currentFen: string;
  previousFen: string | null;
  nowMs: number;
  expiresAtMs: number;
}): T | null {
  const { fallback, currentFen, previousFen, nowMs, expiresAtMs } = params;
  if (!fallback) return null;
  if (fallback.fen !== currentFen && fallback.fen !== previousFen) return null;
  if (fallback.fen === previousFen && nowMs > expiresAtMs) return null;
  return fallback;
}

export function resolveAnalysisDisplayScore(params: {
  frame: AnalysisDisplayFrameLike | null;
  fallback: AnalysisFallbackSnapshotLike | null;
}): number | null {
  const { frame, fallback } = params;
  if (frame?.scoreCp !== null && frame?.scoreCp !== undefined) {
    return frame.scoreCp;
  }
  return fallback?.score ?? null;
}

export function resolveAnalysisDisplayDepth(params: {
  frame: AnalysisDisplayFrameLike | null;
  fallback: AnalysisFallbackSnapshotLike | null;
}): number | null {
  const { frame, fallback } = params;
  if (frame?.depth !== null && frame?.depth !== undefined) {
    return frame.depth;
  }
  return fallback?.depth ?? null;
}
