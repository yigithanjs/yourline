export const HARD_MAX_ANALYSIS_MS = 10_000;
export const MATE_EARLY_STOP_MIN_DEPTH = 12;

export function resolveSearchTimeoutMs(movetimeMs: number): number {
  const safeMovetime = Number.isFinite(movetimeMs) ? Math.max(0, Math.round(movetimeMs)) : 0;
  const scaledTimeout = Math.max(6000, safeMovetime * 2 + 2000);
  return Math.min(HARD_MAX_ANALYSIS_MS, scaledTimeout);
}

export function shouldEarlyStopFromMate(mateIn: number | null, depth: number): boolean {
  if (mateIn === null) return false;
  return depth >= MATE_EARLY_STOP_MIN_DEPTH;
}
