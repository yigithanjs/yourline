import type { StockfishMultiPvLine } from "@/lib/stockfish-insight";

export const INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH = 18;
export const INTERACTIVE_ANALYSIS_MOBILE_MIN_DEPTH = 14;
export const INTERACTIVE_ANALYSIS_MAX_DEPTH = 30;
export const INTERACTIVE_ANALYSIS_DEEPEN_STEP = 4;
export const INTERACTIVE_ANALYSIS_EMPTY_RETRY_DELAY_MS = 750;
export const INTERACTIVE_ANALYSIS_EMPTY_RETRY_LIMIT = 5;
export const COMPUTER_REVIEW_DESKTOP_TARGET_DEPTH = 22;
export const COMPUTER_REVIEW_MOBILE_TARGET_DEPTH = 20;
export const COMPUTER_REVIEW_DESKTOP_TIMEOUT_MS = 15_000;
export const COMPUTER_REVIEW_MOBILE_TIMEOUT_MS = 9_000;
export const ANALYSIS_TRANSITION_FALLBACK_MS = 900;

function clampDepth(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.round(value));
}

export function resolveInteractiveAnalysisBaselineDepth({
  preferredDepth,
  isMobileProfile,
}: {
  preferredDepth: number;
  isMobileProfile: boolean;
}): number {
  const minimumDepth = isMobileProfile
    ? INTERACTIVE_ANALYSIS_MOBILE_MIN_DEPTH
    : INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH;
  const requestedDepth = clampDepth(preferredDepth, minimumDepth);
  return Math.max(
    minimumDepth,
    Math.min(INTERACTIVE_ANALYSIS_MAX_DEPTH, requestedDepth),
  );
}

export function resolveInteractiveAnalysisTargetDepth({
  preferredDepth,
  requestedDepth,
  overrideDepth,
  isMobileProfile,
}: {
  preferredDepth: number;
  requestedDepth: number;
  overrideDepth?: number;
  isMobileProfile: boolean;
}): number {
  const baselineDepth = resolveInteractiveAnalysisBaselineDepth({
    preferredDepth,
    isMobileProfile,
  });
  const hasOverride =
    overrideDepth !== undefined && Number.isFinite(overrideDepth);
  const rawDepth = hasOverride ? overrideDepth : requestedDepth;
  const normalizedDepth = clampDepth(rawDepth, baselineDepth);
  const profileDepth =
    isMobileProfile &&
    !hasOverride &&
    normalizedDepth <= INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH
      ? baselineDepth
      : normalizedDepth;

  return Math.max(
    baselineDepth,
    Math.min(INTERACTIVE_ANALYSIS_MAX_DEPTH, profileDepth),
  );
}

export function hasUsableInteractiveAnalysisPayload(payload: {
  scoreCp: number | null;
  mateIn?: number | null;
  multiPv?: StockfishMultiPvLine[];
}): boolean {
  if (payload.scoreCp !== null || payload.mateIn !== null) return true;
  return (
    payload.multiPv?.some(
      (line) => line.scoreCp !== null || line.mateIn !== null,
    ) ?? false
  );
}
