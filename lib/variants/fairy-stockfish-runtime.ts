import { parseDepth } from "@/lib/chess-analysis-primitives";
import { parseBestMove } from "@/lib/chess-engine-helpers";
import { parseEngineScoreLine } from "@/lib/engine-score";
import {
  FAIRY_STOCKFISH_ASSET_BASE_URL,
  joinAssetUrl,
  VARIANT_ASSET_BASE_URL,
} from "@/lib/asset-urls";
import type {
  SupportedVariant,
  VariantAnalysisEngine,
  VariantAnalysisOptions,
  VariantAnalysisResult,
} from "@/lib/variants/variant-runtime-types";

export type FairyRules = SupportedVariant | "chess960" | "horde" | "racingkings" | "kingofthehill" | "3check" | "antichess";
export const FAIRY_STOCKFISH_HOST_URL = "/variant-runtime/fairy-stockfish-host.js?v=compressed2";
export const FAIRY_STOCKFISH_SCRIPT_URL = "/fairy-stockfish/stockfish.js";
export const FAIRY_STOCKFISH_WASM_URL = joinAssetUrl(
  FAIRY_STOCKFISH_ASSET_BASE_URL,
  "stockfish.wasm",
);
export const FAIRY_STOCKFISH_THREAD_WORKER_URL = "/fairy-stockfish/stockfish.worker.js";
export const FAIRY_STOCKFISH_NETWORK_URLS: Partial<Record<FairyRules, string>> = {
  atomic: joinAssetUrl(VARIANT_ASSET_BASE_URL, "networks/atomic-2cf13ff256cc.nnue"),
  crazyhouse: joinAssetUrl(
    VARIANT_ASSET_BASE_URL,
    "networks/crazyhouse-8ebf84784ad2.nnue",
  ),
};

const CACHE_LIMIT = 96;
const READY_TIMEOUT_MS = 60_000;
const DEFAULT_SEARCH_TIMEOUT_MS = 15_000;
const IDLE_TERMINATE_MS = 30_000;

type FairyWorkerMessage =
  | { type: "error"; message: string }
  | { type: "line"; line: string; ownerId: string | null }
  | { type: "nnue"; filename: string | null }
  | { type: "downloading" }
  | { type: "ready" };

type AnalysisRequest = {
  cancelled: boolean;
  cacheKey: string;
  fen: string;
  id: string;
  options: NormalizedAnalysisOptions;
  onProgress?: (result: VariantAnalysisResult) => void;
  reject: (error: Error) => void;
  removeAbortListener: () => void;
  resolve: (result: VariantAnalysisResult) => void;
  settled: boolean;
};

type NormalizedAnalysisOptions = {
  depth: number;
  movetimeMs: number | null;
  priority: "high" | "normal";
};

type ActiveSearch = {
  bestMoveUci: string | null;
  depthReached: number;
  lastProgressDepth: number;
  mateIn: number | null;
  ownerId: string;
  onProgress?: (result: VariantAnalysisResult) => void;
  reject: (error: Error) => void;
  resolve: (result: VariantAnalysisResult) => void;
  scoreCp: number | null;
  targetDepth: number;
  timeoutId: number;
};

type ReadyWaiter = {
  reject: (error: Error) => void;
  resolve: () => void;
  timeoutId: number;
};

class FairyTimeoutError extends Error {
  constructor() {
    super("Fairy-Stockfish analysis timed out.");
    this.name = "FairyTimeoutError";
  }
}

function createAbortError(): Error {
  const error = new Error("Fairy-Stockfish analysis was cancelled.");
  error.name = "AbortError";
  return error;
}

function requireBrowserIsolation(): void {
  if (typeof window === "undefined") {
    throw new Error("Fairy-Stockfish can only run in the browser.");
  }
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === "undefined") {
    throw new Error(
      "Fairy-Stockfish requires a cross-origin-isolated page with SharedArrayBuffer support.",
    );
  }
}

function normalizeOptions(options: VariantAnalysisOptions): NormalizedAnalysisOptions {
  const depth = Math.max(1, Math.min(20, Math.trunc(options.depth ?? 6)));
  const movetimeMs =
    typeof options.movetimeMs === "number"
      ? Math.max(100, Math.min(10_000, Math.trunc(options.movetimeMs)))
      : null;
  return {
    depth,
    movetimeMs,
    priority: options.priority ?? "normal",
  };
}

function makeCacheKey(
  variant: FairyRules,
  fen: string,
  options: NormalizedAnalysisOptions,
): string {
  return `${variant}|${fen}|d${options.depth}|t${options.movetimeMs ?? "depth"}`;
}

export function clampFairyReportedDepth(reportedDepth: number, targetDepth: number): number {
  return Math.min(targetDepth, Math.max(0, reportedDepth));
}

class FairyStockfishManager {
  private activeSearch: ActiveSearch | null = null;
  private cache = new Map<string, VariantAnalysisResult>();
  private idleTerminateId: number | null = null;
  private initPromise: Promise<void> | null = null;
  private initReject: ((error: Error) => void) | null = null;
  private initResolve: (() => void) | null = null;
  private processing = false;
  private processingRequest: AnalysisRequest | null = null;
  private queue: AnalysisRequest[] = [];
  private readyWaiters = new Map<string, ReadyWaiter>();
  private requestCounter = 0;
  private retainCount = 0;
  private worker: Worker | null = null;

  constructor(private readonly variant: FairyRules) {}

  prepare(): Promise<void> {
    return this.ensureReady();
  }

  retain(): void {
    this.retainCount += 1;
    if (this.idleTerminateId !== null) {
      window.clearTimeout(this.idleTerminateId);
      this.idleTerminateId = null;
    }
  }

  release(): void {
    this.retainCount = Math.max(0, this.retainCount - 1);
    if (this.retainCount > 0 || this.idleTerminateId !== null) return;
    this.idleTerminateId = window.setTimeout(() => {
      this.idleTerminateId = null;
      if (this.retainCount === 0 && !this.processing && this.queue.length === 0) {
        this.terminate();
      }
    }, IDLE_TERMINATE_MS);
  }

  analyze(
    fen: string,
    options: VariantAnalysisOptions = {},
  ): Promise<VariantAnalysisResult> {
    requireBrowserIsolation();
    const normalized = normalizeOptions(options);
    const cacheKey = makeCacheKey(this.variant, fen, normalized);
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, cached);
      options.onProgress?.({ ...cached });
      return Promise.resolve({ ...cached });
    }
    if (options.signal?.aborted) return Promise.reject(createAbortError());

    return new Promise<VariantAnalysisResult>((resolve, reject) => {
      const id = `fairy-${++this.requestCounter}`;
      const abortListener = () => this.cancel(id);
      options.signal?.addEventListener("abort", abortListener, { once: true });
      const request: AnalysisRequest = {
        cancelled: false,
        cacheKey,
        fen,
        id,
        options: normalized,
        onProgress: options.onProgress,
        reject,
        removeAbortListener: () => options.signal?.removeEventListener("abort", abortListener),
        resolve,
        settled: false,
      };
      if (normalized.priority === "high") {
        const normalIndex = this.queue.findIndex((entry) => entry.options.priority === "normal");
        if (normalIndex >= 0) this.queue.splice(normalIndex, 0, request);
        else this.queue.push(request);
      } else {
        this.queue.push(request);
      }
      this.startNext();
    });
  }

  private cancel(id: string): void {
    const queuedIndex = this.queue.findIndex((request) => request.id === id);
    if (queuedIndex >= 0) {
      const [request] = this.queue.splice(queuedIndex, 1);
      if (request) {
        request.cancelled = true;
        this.rejectRequest(request, createAbortError());
      }
      return;
    }
    if (this.activeSearch?.ownerId === id) {
      this.command("stop", id);
      this.activeSearch.reject(createAbortError());
      return;
    }
    if (this.processingRequest?.id === id) {
      this.processingRequest.cancelled = true;
      const activeOwnerId = this.activeSearch?.ownerId;
      if (activeOwnerId?.startsWith(id)) {
        this.command("stop", activeOwnerId);
        this.activeSearch?.reject(createAbortError());
      }
      this.rejectRequest(this.processingRequest, createAbortError());
    }
  }

  private startNext(): void {
    if (this.processing) return;
    const request = this.queue.shift();
    if (!request) return;
    this.processing = true;
    this.processingRequest = request;
    void this.executeRequest(request)
      .then((result) => {
        if (request.cancelled) return;
        this.putCache(request.cacheKey, result);
        this.resolveRequest(request, result);
      })
      .catch((error) => {
        this.rejectRequest(
          request,
          error instanceof Error ? error : new Error("Fairy-Stockfish analysis failed."),
        );
      })
      .finally(() => {
        this.processingRequest = null;
        this.processing = false;
        this.startNext();
      });
  }

  private async executeRequest(request: AnalysisRequest): Promise<VariantAnalysisResult> {
    await this.ensureReady();
    if (request.cancelled) throw createAbortError();
    try {
      return await this.runSearch(request.id, request.fen, request.options, request.onProgress);
    } catch (error) {
      if (!(error instanceof FairyTimeoutError) || request.cancelled) throw error;
      const retryOptions: NormalizedAnalysisOptions = {
        ...request.options,
        depth: Math.max(1, Math.min(request.options.depth, 4)),
        movetimeMs:
          request.options.movetimeMs === null
            ? 500
            : Math.max(150, Math.min(500, Math.round(request.options.movetimeMs / 2))),
      };
      return this.runSearch(`${request.id}-retry`, request.fen, retryOptions, request.onProgress);
    }
  }

  private async runSearch(
    ownerId: string,
    fen: string,
    options: NormalizedAnalysisOptions,
    onProgress?: (result: VariantAnalysisResult) => void,
  ): Promise<VariantAnalysisResult> {
    await this.drain(`${ownerId}-drain`);
    const timeoutMs =
      options.movetimeMs === null
        ? DEFAULT_SEARCH_TIMEOUT_MS
        : Math.max(3_000, options.movetimeMs + 4_000);
    return new Promise<VariantAnalysisResult>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        if (this.activeSearch?.ownerId !== ownerId) return;
        this.command("stop", ownerId);
        this.activeSearch = null;
        reject(new FairyTimeoutError());
      }, timeoutMs);
      this.activeSearch = {
        bestMoveUci: null,
        depthReached: 0,
        lastProgressDepth: 0,
        mateIn: null,
        ownerId,
        onProgress,
        reject: (error) => {
          window.clearTimeout(timeoutId);
          if (this.activeSearch?.ownerId === ownerId) this.activeSearch = null;
          reject(error);
        },
        resolve: (result) => {
          window.clearTimeout(timeoutId);
          if (this.activeSearch?.ownerId === ownerId) this.activeSearch = null;
          resolve(result);
        },
        scoreCp: null,
        targetDepth: options.depth,
        timeoutId,
      };
      this.command(`position fen ${fen}`, ownerId);
      this.command(
        options.movetimeMs === null ? `go depth ${options.depth}` : `go movetime ${options.movetimeMs}`,
        ownerId,
      );
    });
  }

  private drain(ownerId: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        this.readyWaiters.delete(ownerId);
        reject(new Error("Fairy-Stockfish did not drain before the next search."));
      }, READY_TIMEOUT_MS);
      this.readyWaiters.set(ownerId, { reject, resolve, timeoutId });
      this.command("stop", ownerId);
      this.command("isready", ownerId);
    });
  }

  private ensureReady(): Promise<void> {
    requireBrowserIsolation();
    if (this.initPromise) return this.initPromise;
    this.initPromise = new Promise<void>((resolve, reject) => {
      this.initResolve = resolve;
      this.initReject = reject;
      const worker = new Worker(FAIRY_STOCKFISH_HOST_URL);
      this.worker = worker;
      // The timeout measures lack of progress, independent of total download time.
      let timer: number;
      const armTimeout = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          if (this.worker !== worker || !this.initResolve) return;
          this.handleWorkerError(new Error("Fairy-Stockfish did not become ready."));
        }, READY_TIMEOUT_MS);
      };
      armTimeout();
      worker.addEventListener("message", (event: MessageEvent<FairyWorkerMessage>) => {
        if (this.worker !== worker) return;
        if (event.data.type === "downloading") {
          if (this.initResolve) armTimeout();
          return;
        }
        if (event.data.type === "ready" || event.data.type === "error") window.clearTimeout(timer);
        this.handleWorkerMessage(event.data);
      });
      worker.addEventListener("error", () => {
        if (this.worker !== worker) return;
        window.clearTimeout(timer);
        this.handleWorkerError(new Error("Fairy-Stockfish worker failed to load."));
      });
      worker.postMessage({
        type: "init",
        variant: this.variant,
        assets: {
          networkUrl: FAIRY_STOCKFISH_NETWORK_URLS[this.variant],
          scriptUrl: FAIRY_STOCKFISH_SCRIPT_URL,
          threadWorkerUrl: FAIRY_STOCKFISH_THREAD_WORKER_URL,
          wasmUrl: FAIRY_STOCKFISH_WASM_URL,
        },
      });

    });
    return this.initPromise;
  }

  private handleWorkerMessage(message: FairyWorkerMessage): void {
    if (message.type === "ready") {
      const resolve = this.initResolve;
      this.initResolve = null;
      this.initReject = null;
      resolve?.();
      return;
    }
    if (message.type === "error") {
      this.handleWorkerError(new Error(message.message));
      return;
    }
    if (message.type === "nnue" || message.type === "downloading") return;
    const waiter = message.ownerId ? this.readyWaiters.get(message.ownerId) : null;
    if (waiter && message.line === "readyok") {
      window.clearTimeout(waiter.timeoutId);
      this.readyWaiters.delete(message.ownerId ?? "");
      waiter.resolve();
      return;
    }
    const active = this.activeSearch;
    if (!active || message.ownerId !== active.ownerId) return;
    const score = parseEngineScoreLine(message.line);
    if (score) {
      active.scoreCp = score.normalizedCp;
      active.mateIn = score.mateIn;
      active.bestMoveUci = score.pvUci[0] ?? active.bestMoveUci;
      active.depthReached = clampFairyReportedDepth(
        Math.max(active.depthReached, score.depth ?? 0),
        active.targetDepth,
      );
      if (active.bestMoveUci && active.depthReached > active.lastProgressDepth) {
        active.lastProgressDepth = active.depthReached;
        try {
          active.onProgress?.({
            bestMoveUci: active.bestMoveUci,
            depthReached: active.depthReached,
            mateIn: active.mateIn,
            scoreCp: active.scoreCp,
          });
        } catch {
          // UI progress is optional and must not interrupt the engine search.
        }
      }
    } else {
      active.depthReached = clampFairyReportedDepth(
        Math.max(active.depthReached, parseDepth(message.line) ?? 0),
        active.targetDepth,
      );
    }
    if (!message.line.startsWith("bestmove ")) return;
    active.resolve({
      bestMoveUci: parseBestMove(message.line) ?? active.bestMoveUci,
      depthReached: active.depthReached,
      mateIn: active.mateIn,
      scoreCp: active.scoreCp,
    });
  }

  private handleWorkerError(error: Error): void {
    const reject = this.initReject;
    this.initReject = null;
    this.initResolve = null;
    reject?.(error);
    if (reject) this.terminate();
    for (const waiter of this.readyWaiters.values()) {
      window.clearTimeout(waiter.timeoutId);
      waiter.reject(error);
    }
    this.readyWaiters.clear();
    this.activeSearch?.reject(error);
    this.activeSearch = null;
  }

  private command(command: string, ownerId: string): void {
    this.worker?.postMessage({ type: "command", command, ownerId });
  }

  private putCache(key: string, result: VariantAnalysisResult): void {
    this.cache.set(key, { ...result });
    while (this.cache.size > CACHE_LIMIT) {
      const oldestKey = this.cache.keys().next().value as string | undefined;
      if (!oldestKey) break;
      this.cache.delete(oldestKey);
    }
  }

  private resolveRequest(request: AnalysisRequest, result: VariantAnalysisResult): void {
    if (request.settled) return;
    request.settled = true;
    request.removeAbortListener();
    request.resolve({ ...result });
  }

  private rejectRequest(request: AnalysisRequest, error: Error): void {
    if (request.settled) return;
    request.settled = true;
    request.removeAbortListener();
    request.reject(error);
  }

  private terminate(): void {
    this.worker?.postMessage({ type: "terminate" });
    this.worker?.terminate();
    this.worker = null;
    this.initPromise = null;
    this.initReject = null;
    this.initResolve = null;
    this.cache.clear();
  }
}

const managers = new Map<FairyRules, FairyStockfishManager>();

function getManager(variant: FairyRules): FairyStockfishManager {
  const existing = managers.get(variant);
  if (existing) return existing;
  const manager = new FairyStockfishManager(variant);
  managers.set(variant, manager);
  return manager;
}

export async function createFairyStockfishAnalysisEngine(
  variant: FairyRules,
): Promise<VariantAnalysisEngine> {
  requireBrowserIsolation();
  const manager = getManager(variant);
  manager.retain();
  try {
    await manager.prepare();
  } catch (error) {
    manager.release();
    throw error;
  }
  let disposed = false;
  return {
    analyze: (fen, options) => {
      if (disposed) return Promise.reject(new Error("Fairy-Stockfish engine has been disposed."));
      return manager.analyze(fen, options);
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      manager.release();
    },
  };
}
