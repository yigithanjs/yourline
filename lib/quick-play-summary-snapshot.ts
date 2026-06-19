import type {
  MoveAccuracyDetail,
  PuzzleAccuracyResult,
  SummaryTier,
} from "@/lib/quick-play-feedback";

const EVAL_CP_BOUND = 10_000;

export type SummaryComparisonMode = "master_relative" | "engine_only";
export type SummaryTerminalOutcome =
  | "none"
  | "user_checkmated"
  | "opponent_checkmated";

export type QuickPlaySummarySnapshot = {
  positionId: string;
  puzzleIndex: number;
  endedEarly: boolean;
  userMoveCount: number;
  startCp: number;
  endCp: number;
  deltaCp: number;
  masterDeltaCp: number | null;
  gapVsMasterCp: number | null;
  tier: SummaryTier;
  comparisonMode: SummaryComparisonMode;
  terminalOutcome: SummaryTerminalOutcome;
  masterReferenceAccuracy: number | null;
  masterReferenceComparableMoveCount: number;
  masterReferenceStatus: "ready" | "unavailable";
  masterReferenceUnavailableReason: string | null;
  userMovesUci: string[];
  moveDetails: MoveAccuracyDetail[];
  puzzleAccuracy: PuzzleAccuracyResult | null;
  determinismKey: string;
  createdAt: number;
};

export function normalizeEvalCp(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value)) return null;
  return Math.max(-EVAL_CP_BOUND, Math.min(EVAL_CP_BOUND, Math.round(value)));
}

export function normalizeWinPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, value));
}

function normalizeMoveDetail(detail: MoveAccuracyDetail): MoveAccuracyDetail {
  return {
    ...detail,
    lossCp: Math.max(0, detail.lossCp),
    moveAccuracy: normalizeWinPercent(detail.moveAccuracy),
    winPercentBefore: normalizeWinPercent(detail.winPercentBefore),
    winPercentAfter: normalizeWinPercent(detail.winPercentAfter),
    winPercentBest: normalizeWinPercent(detail.winPercentBest),
    winPercentLoss: Math.max(0, detail.winPercentLoss),
    winPercentAfterMaster:
      detail.winPercentAfterMaster === null
        ? null
        : normalizeWinPercent(detail.winPercentAfterMaster),
    vsMasterWinDelta:
      detail.vsMasterWinDelta === null || !Number.isFinite(detail.vsMasterWinDelta)
        ? null
        : detail.vsMasterWinDelta,
  };
}

function freezeCopy<T>(value: T): T {
  if (Array.isArray(value)) {
    const frozenEntries = value.map((entry) => freezeCopy(entry)) as unknown as T;
    return Object.freeze(frozenEntries);
  }
  if (value && typeof value === "object") {
    const next = { ...(value as Record<string, unknown>) };
    Object.keys(next).forEach((key) => {
      const current = next[key];
      if (Array.isArray(current) || (current && typeof current === "object")) {
        next[key] = freezeCopy(current);
      }
    });
    return Object.freeze(next) as T;
  }
  return value;
}

export function buildSummaryDeterminismKey(params: {
  positionId: string;
  userMovesUci: string[];
  startCp: number;
  endCp: number;
  deltaCp: number;
  masterDeltaCp: number | null;
  gapVsMasterCp: number | null;
  tier: SummaryTier;
  comparisonMode: SummaryComparisonMode;
  terminalOutcome: SummaryTerminalOutcome;
  masterReferenceAccuracy: number | null;
  masterReferenceComparableMoveCount: number;
  masterReferenceStatus: "ready" | "unavailable";
}): string {
  return [
    params.positionId,
    params.userMovesUci.join(","),
    params.startCp,
    params.endCp,
    params.deltaCp,
    params.masterDeltaCp ?? "na",
    params.gapVsMasterCp ?? "na",
    params.tier,
    params.comparisonMode,
    params.terminalOutcome,
    params.masterReferenceAccuracy ?? "na",
    params.masterReferenceComparableMoveCount,
    params.masterReferenceStatus,
  ].join("|");
}

export function createQuickPlaySummarySnapshot(params: {
  positionId: string;
  puzzleIndex: number;
  endedEarly: boolean;
  userMovesUci: string[];
  moveDetails: MoveAccuracyDetail[];
  puzzleAccuracy: PuzzleAccuracyResult | null;
  startCp: number;
  endCp: number;
  deltaCp: number;
  masterDeltaCp: number | null;
  gapVsMasterCp: number | null;
  tier: SummaryTier;
  comparisonMode: SummaryComparisonMode;
  terminalOutcome: SummaryTerminalOutcome;
  masterReferenceAccuracy: number | null;
  masterReferenceComparableMoveCount: number;
  masterReferenceStatus: "ready" | "unavailable";
  masterReferenceUnavailableReason: string | null;
}): QuickPlaySummarySnapshot {
  const startCp = normalizeEvalCp(params.startCp) ?? 0;
  const endCp = normalizeEvalCp(params.endCp) ?? startCp;
  const deltaCp = normalizeEvalCp(params.deltaCp) ?? 0;
  const normalizedMoveDetails = params.moveDetails.map(normalizeMoveDetail);
  const normalizedAccuracy = params.puzzleAccuracy
    ? {
      ...params.puzzleAccuracy,
      puzzleAccuracy: normalizeWinPercent(params.puzzleAccuracy.puzzleAccuracy),
      rawPuzzleAccuracy: normalizeWinPercent(params.puzzleAccuracy.rawPuzzleAccuracy),
      weightedLossCp: Math.max(0, params.puzzleAccuracy.weightedLossCp),
      moveDetails: normalizedMoveDetails,
    }
    : null;
  const snapshot: QuickPlaySummarySnapshot = {
    positionId: params.positionId,
    puzzleIndex: params.puzzleIndex,
    endedEarly: params.endedEarly,
    userMoveCount: params.userMovesUci.length,
    userMovesUci: [...params.userMovesUci],
    moveDetails: normalizedMoveDetails,
    puzzleAccuracy: normalizedAccuracy,
    startCp,
    endCp,
    deltaCp,
    masterDeltaCp: normalizeEvalCp(params.masterDeltaCp),
    gapVsMasterCp: normalizeEvalCp(params.gapVsMasterCp),
    tier: params.tier,
    comparisonMode: params.comparisonMode,
    terminalOutcome: params.terminalOutcome,
    masterReferenceAccuracy:
      params.masterReferenceAccuracy === null || !Number.isFinite(params.masterReferenceAccuracy)
        ? null
        : normalizeWinPercent(params.masterReferenceAccuracy),
    masterReferenceComparableMoveCount: Math.max(
      0,
      Math.floor(params.masterReferenceComparableMoveCount),
    ),
    masterReferenceStatus: params.masterReferenceStatus,
    masterReferenceUnavailableReason:
      params.masterReferenceStatus === "unavailable"
        ? params.masterReferenceUnavailableReason ?? null
        : null,
    determinismKey: buildSummaryDeterminismKey({
      positionId: params.positionId,
      userMovesUci: params.userMovesUci,
      startCp,
      endCp,
      deltaCp,
      masterDeltaCp: normalizeEvalCp(params.masterDeltaCp),
      gapVsMasterCp: normalizeEvalCp(params.gapVsMasterCp),
      tier: params.tier,
      comparisonMode: params.comparisonMode,
      terminalOutcome: params.terminalOutcome,
      masterReferenceAccuracy:
        params.masterReferenceAccuracy === null || !Number.isFinite(params.masterReferenceAccuracy)
          ? null
          : normalizeWinPercent(params.masterReferenceAccuracy),
      masterReferenceComparableMoveCount: Math.max(
        0,
        Math.floor(params.masterReferenceComparableMoveCount),
      ),
      masterReferenceStatus: params.masterReferenceStatus,
    }),
    createdAt: Date.now(),
  };
  return freezeCopy(snapshot);
}
