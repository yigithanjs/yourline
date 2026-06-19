import {
  createManagedStockfishWorker,
  type ManagedStockfishWorker,
} from "@/lib/stockfish-queue";
import type {
  StockfishChannel,
  StockfishQueuePriority,
  StockfishSearchRequestMeta,
} from "@/lib/stockfish-reliability";
import { STOCKFISH_WORKER_URL } from "@/lib/stockfish-runtime";

const IDLE_DISPOSE_MS = 45_000;
const HIGH_PRIORITY_BURST_LIMIT = 3;

const channelRefs: Record<StockfishChannel, number> = {
  quick_play: 0,
  analysis: 0,
  training: 0,
};

type PendingTask<T> = {
  sequence: number;
  channel: StockfishChannel;
  priority: StockfishQueuePriority;
  requestMeta: StockfishSearchRequestMeta | null;
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
};

export type EnqueueGlobalStockfishTaskOptions = {
  channel: StockfishChannel;
  priority?: StockfishQueuePriority;
  requestMeta?: StockfishSearchRequestMeta;
};

let sharedManager: ManagedStockfishWorker | null = null;
let idleDisposeTimer: number | null = null;
let pendingSequence = 0;
let runningTask: PendingTask<unknown> | null = null;
let highPriorityStreak = 0;
const pendingTasks: PendingTask<unknown>[] = [];

function clearIdleDisposeTimer() {
  if (idleDisposeTimer === null || typeof window === "undefined") return;
  window.clearTimeout(idleDisposeTimer);
  idleDisposeTimer = null;
}

function getActiveRefCount(): number {
  return channelRefs.quick_play + channelRefs.analysis + channelRefs.training;
}

function ensureManager(): ManagedStockfishWorker {
  if (!sharedManager) {
    sharedManager = createManagedStockfishWorker({
      workerUrl: STOCKFISH_WORKER_URL,
      threads: 1,
      hashSizeMb: 16,
    });
  }
  return sharedManager;
}

function pullNextTask(): PendingTask<unknown> | null {
  if (pendingTasks.length === 0) return null;

  let firstHighIndex = -1;
  let firstNormalIndex = -1;
  for (let i = 0; i < pendingTasks.length; i += 1) {
    const task = pendingTasks[i];
    if (!task) continue;
    if (task.priority === "high") {
      firstHighIndex = i;
      break;
    }
    if (firstNormalIndex < 0) {
      firstNormalIndex = i;
    }
  }

  let nextIndex = firstNormalIndex >= 0 ? firstNormalIndex : 0;
  if (firstHighIndex >= 0) {
    const hasNormalWaiting = firstNormalIndex >= 0;
    const shouldServeNormal = hasNormalWaiting && highPriorityStreak >= HIGH_PRIORITY_BURST_LIMIT;
    nextIndex = shouldServeNormal ? firstNormalIndex : firstHighIndex;
  }

  const next = pendingTasks.splice(nextIndex, 1)[0] ?? null;
  if (!next) return null;

  if (next.priority === "high") {
    highPriorityStreak += 1;
  } else {
    highPriorityStreak = 0;
  }

  return next;
}

function runPendingQueue(): void {
  if (runningTask) return;

  const next = pullNextTask();
  if (!next) return;
  runningTask = next;

  Promise.resolve()
    .then(next.run)
    .then((value) => {
      next.resolve(value);
    })
    .catch((error: unknown) => {
      next.reject(error);
    })
    .finally(() => {
      if (runningTask?.sequence === next.sequence) {
        runningTask = null;
      }
      runPendingQueue();
    });
}

export function getGlobalStockfishManager(channel: StockfishChannel): ManagedStockfishWorker {
  channelRefs[channel] += 1;
  clearIdleDisposeTimer();
  return ensureManager();
}

export function releaseGlobalStockfishManager(channel: StockfishChannel): void {
  channelRefs[channel] = Math.max(0, channelRefs[channel] - 1);
  if (getActiveRefCount() > 0) return;
  if (!sharedManager) return;

  clearIdleDisposeTimer();
  if (typeof window === "undefined") {
    sharedManager.dispose();
    sharedManager = null;
    return;
  }

  idleDisposeTimer = window.setTimeout(() => {
    if (getActiveRefCount() > 0) return;
    sharedManager?.dispose();
    sharedManager = null;
    idleDisposeTimer = null;
  }, IDLE_DISPOSE_MS);
}

export function enqueueGlobalStockfishTask<T>(
  task: () => Promise<T>,
  options: EnqueueGlobalStockfishTaskOptions,
): Promise<T> {
  const priority = options.priority ?? "normal";
  const requestMeta = options.requestMeta ?? null;

  return new Promise<T>((resolve, reject) => {
    pendingTasks.push({
      sequence: pendingSequence++,
      channel: options.channel,
      priority,
      requestMeta,
      run: task,
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    runPendingQueue();
  });
}

// Test-only hook for deterministic queue unit tests.
export function __resetGlobalStockfishQueueForTests(): void {
  pendingTasks.length = 0;
  runningTask = null;
  pendingSequence = 0;
  highPriorityStreak = 0;
}
