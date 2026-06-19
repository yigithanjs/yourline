export type StockfishChannel = "quick_play" | "analysis" | "training";

export type StockfishSearchMode = "interactive" | "summary" | "computer_review";

export type StockfishQueuePriority = "high" | "normal";

export type StockfishCompletionReason =
  | "bestmove"
  | "aborted"
  | "timeout"
  | "no_worker"
  | "error";

export type StockfishReliabilityDiagnostics = {
  drainTimeoutCount: number;
  staleLineRejectCount: number;
  restartCount: number;
  timeoutFallbackCount: number;
};

export type StockfishSearchRequestMeta = {
  searchId: string;
  channel: StockfishChannel;
  fenFingerprint: string;
  startedAt: number;
  mode: StockfishSearchMode;
};

export function createStockfishReliabilityDiagnostics(): StockfishReliabilityDiagnostics {
  return {
    drainTimeoutCount: 0,
    staleLineRejectCount: 0,
    restartCount: 0,
    timeoutFallbackCount: 0,
  };
}

export function cloneStockfishReliabilityDiagnostics(
  diagnostics: StockfishReliabilityDiagnostics,
): StockfishReliabilityDiagnostics {
  return {
    drainTimeoutCount: diagnostics.drainTimeoutCount,
    staleLineRejectCount: diagnostics.staleLineRejectCount,
    restartCount: diagnostics.restartCount,
    timeoutFallbackCount: diagnostics.timeoutFallbackCount,
  };
}

export function incrementStockfishDiagnostic(
  diagnostics: StockfishReliabilityDiagnostics,
  key: keyof StockfishReliabilityDiagnostics,
  amount = 1,
): void {
  diagnostics[key] += Math.max(1, Math.round(amount));
}

export function createStockfishSearchId(prefix: StockfishChannel): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
}

export function fingerprintFen(fen: string): string {
  const normalized = fen.trim().toLowerCase();
  const parts = normalized.split(/\s+/).slice(0, 4);
  return parts.join(" ");
}

export function createSearchRequestMeta(params: {
  channel: StockfishChannel;
  fen: string;
  mode: StockfishSearchMode;
  startedAt?: number;
}): StockfishSearchRequestMeta {
  return {
    searchId: createStockfishSearchId(params.channel),
    channel: params.channel,
    fenFingerprint: fingerprintFen(params.fen),
    startedAt: params.startedAt ?? Date.now(),
    mode: params.mode,
  };
}

export function resolveSearchOwnershipMatch(params: {
  activeSearchId: string | null;
  expectedSearchId: string;
  diagnostics?: StockfishReliabilityDiagnostics;
}): boolean {
  const matched = params.activeSearchId === params.expectedSearchId;
  if (!matched && params.diagnostics) {
    incrementStockfishDiagnostic(params.diagnostics, "staleLineRejectCount");
  }
  return matched;
}
