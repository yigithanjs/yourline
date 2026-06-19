import { STOCKFISH_WORKER_URL } from "@/lib/stockfish-runtime";

type PromiseQueueRef = { current: Promise<unknown> };

export type ManagedStockfishWorker = {
  getWorker: () => Worker | null;
  requestReady: () => void;
  restart: () => Worker | null;
  getRestartCount: () => number;
  dispose: () => void;
};

export type ManagedStockfishWorkerOptions = {
  workerUrl?: string;
  threads?: number;
  hashSizeMb?: number;
  heartbeatMs?: number;
  staleAfterMs?: number;
  onWorker?: (worker: Worker | null) => void;
  initializeWorker?: (worker: Worker) => void;
};

function canUseWorkers(): boolean {
  return typeof window !== "undefined" && typeof Worker !== "undefined";
}

export function enqueueStockfishTask<T>(
  queueRef: PromiseQueueRef,
  task: () => Promise<T>,
): Promise<T> {
  const next = queueRef.current.catch(() => undefined).then(task);
  queueRef.current = next.catch(() => undefined);
  return next;
}

export function createManagedStockfishWorker(
  options: ManagedStockfishWorkerOptions = {},
): ManagedStockfishWorker {
  const workerUrl = options.workerUrl ?? STOCKFISH_WORKER_URL;
  const heartbeatMs = Math.max(2000, options.heartbeatMs ?? 10000);
  const staleAfterMs = Math.max(8000, options.staleAfterMs ?? 30000);

  let disposed = false;
  let worker: Worker | null = null;
  let heartbeatId: number | null = null;
  let lastMessageAt = Date.now();
  let restarting = false;
  let restartCount = 0;

  const markAlive = () => {
    lastMessageAt = Date.now();
  };

  const detachWorker = (target: Worker | null) => {
    if (!target) return;
    target.removeEventListener("message", markAlive);
    target.removeEventListener("error", handleWorkerFailure as EventListener);
    target.removeEventListener("messageerror", handleWorkerFailure as EventListener);
    try {
      target.postMessage("quit");
    } catch {
      // ignore
    }
    target.terminate();
  };

  const initialize = (target: Worker) => {
    target.postMessage("uci");
    if (typeof options.threads === "number" && options.threads >= 1) {
      target.postMessage(`setoption name Threads value ${Math.trunc(options.threads)}`);
    }
    if (typeof options.hashSizeMb === "number" && options.hashSizeMb >= 1) {
      target.postMessage(`setoption name Hash value ${Math.trunc(options.hashSizeMb)}`);
    }
    options.initializeWorker?.(target);
    target.postMessage("isready");
  };

  const createWorker = (): Worker | null => {
    if (!canUseWorkers() || disposed) return null;
    try {
      const target = new Worker(workerUrl);
      target.addEventListener("message", markAlive);
      target.addEventListener("error", handleWorkerFailure as EventListener);
      target.addEventListener("messageerror", handleWorkerFailure as EventListener);
      markAlive();
      initialize(target);
      options.onWorker?.(target);
      return target;
    } catch {
      options.onWorker?.(null);
      return null;
    }
  };

  function restartWorker(): Worker | null {
    if (disposed) return null;
    if (restarting) return worker;
    restarting = true;
    try {
      restartCount += 1;
      const previous = worker;
      worker = null;
      options.onWorker?.(null);
      detachWorker(previous);
      worker = createWorker();
      return worker;
    } finally {
      restarting = false;
    }
  }

  function handleWorkerFailure() {
    if (disposed) return;
    restartWorker();
  }

  const requestReady = () => {
    if (!worker) return;
    try {
      worker.postMessage("isready");
    } catch {
      restartWorker();
    }
  };

  const startHeartbeat = () => {
    if (typeof window === "undefined" || heartbeatId !== null) return;
    heartbeatId = window.setInterval(() => {
      if (disposed || !worker) return;
      const now = Date.now();
      if (now - lastMessageAt > staleAfterMs) {
        restartWorker();
        return;
      }
      requestReady();
    }, heartbeatMs);
  };

  worker = createWorker();
  startHeartbeat();

  return {
    getWorker: () => worker,
    requestReady,
    restart: () => restartWorker(),
    getRestartCount: () => restartCount,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      if (heartbeatId !== null && typeof window !== "undefined") {
        window.clearInterval(heartbeatId);
      }
      heartbeatId = null;
      const active = worker;
      worker = null;
      options.onWorker?.(null);
      detachWorker(active);
    },
  };
}
