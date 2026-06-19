import {
  incrementStockfishDiagnostic,
  type StockfishReliabilityDiagnostics,
  type StockfishSearchMode,
} from "@/lib/stockfish-reliability";

type DrainableStockfishWorker = Pick<
  Worker,
  "postMessage" | "addEventListener" | "removeEventListener"
>;

type StopAndDrainOptions = {
  mode?: StockfishSearchMode;
  strictReady?: boolean;
  timeoutMs?: number;
  diagnostics?: StockfishReliabilityDiagnostics;
};

const DRAIN_TIMEOUT_BY_MODE: Record<StockfishSearchMode, number> = {
  interactive: 450,
  summary: 1_200,
  computer_review: 900,
};

const STRICT_READY_BY_MODE: Record<StockfishSearchMode, boolean> = {
  interactive: false,
  summary: true,
  computer_review: false,
};

export async function stopAndDrainStockfishSearch(
  worker: DrainableStockfishWorker,
  options?: StopAndDrainOptions,
): Promise<void> {
  const mode = options?.mode ?? "interactive";
  const strictReady = options?.strictReady ?? STRICT_READY_BY_MODE[mode];
  const timeoutMs = Math.max(120, options?.timeoutMs ?? DRAIN_TIMEOUT_BY_MODE[mode]);
  const retryTimeoutMs = Math.max(120, Math.floor(timeoutMs * 0.35));

  await new Promise<void>((resolve) => {
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let readySeen = false;
    let retryRemaining = strictReady ? 1 : 0;

    const cleanup = () => {
      worker.removeEventListener("message", handleMessage);
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const settle = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const handleMessage = (event: MessageEvent) => {
      const line = typeof event.data === "string" ? event.data.trim().toLowerCase() : "";
      if (line === "readyok") {
        readySeen = true;
        settle();
      }
    };

    const armTimeout = (nextTimeoutMs: number) => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      timeoutId = setTimeout(() => {
        if (readySeen) {
          settle();
          return;
        }
        if (retryRemaining > 0) {
          retryRemaining -= 1;
          try {
            worker.postMessage("isready");
          } catch {
            // ignore and fall through to timeout settle on next arm
          }
          armTimeout(retryTimeoutMs);
          return;
        }
        if (options?.diagnostics) {
          incrementStockfishDiagnostic(options.diagnostics, "drainTimeoutCount");
        }
        settle();
      }, nextTimeoutMs);
    };

    worker.addEventListener("message", handleMessage);
    armTimeout(timeoutMs);

    try {
      worker.postMessage("stop");
    } catch {
      // Best-effort stop; drain still continues.
    }

    try {
      worker.postMessage("isready");
    } catch {
      settle();
    }
  });
}
