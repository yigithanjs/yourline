"use client";

import type * as Ort from "onnxruntime-web";

import {
  assetDirectoryUrl,
  joinAssetUrl,
  MAIA2_ASSET_BASE_URL,
} from "@/lib/asset-urls";
import { maia3Moves, maia3Tokens } from "./maia3-policy";
import {
  sampleMaia2Move,
  type Maia2Move,
  type Maia2SamplingOptions,
} from "@/lib/maia2/maia2-sampling";

export type Maia2Prediction = {
  moves: Maia2Move[];
  winProbability: number | null;
};

export type Maia2PredictOptions = {
  fen: string;
  previous?: readonly string[];
  eloSelf: number;
  eloOppo: number;
};

export type Maia2PlayOptions = Maia2PredictOptions & Maia2SamplingOptions;

const MODEL_URL = joinAssetUrl(
  MAIA2_ASSET_BASE_URL,
  "models/maia3-5m-4caa48ca.onnx",
);
const ORT_WASM_BASE_URL = assetDirectoryUrl(MAIA2_ASSET_BASE_URL, "ort");
const PRIMARY_WASM_URL = joinAssetUrl(
  ORT_WASM_BASE_URL,
  "ort-wasm-simd-threaded.wasm",
);
const MODEL_CACHE_DB = "yourline-maia2-model-cache";
const MODEL_CACHE_STORE = "models";
const MODEL_CACHE_KEY = "maia3-5m-4caa48ca";
const MAIA2_PUBLIC_ASSETS_AVAILABLE = true;
const MAIA2_ASSETS_UNAVAILABLE_MESSAGE =
  "Maia-3 browser assets are not included in this public build.";

let singleton: Maia2BrowserEngine | null = null;

export function areMaia2BrowserAssetsAvailable(): boolean {
  return MAIA2_PUBLIC_ASSETS_AVAILABLE;
}

export type Maia2InstallProgress = {
  phase:
    | "checking"
    | "downloading-model"
    | "caching-model"
    | "warming-runtime"
    | "verifying"
    | "ready";
  loadedBytes: number;
  totalBytes: number | null;
};

async function openModelCache(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  return new Promise((resolve) => {
    const request = window.indexedDB.open(MODEL_CACHE_DB, 1);
    request.onerror = () => resolve(null);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MODEL_CACHE_STORE)) {
        db.createObjectStore(MODEL_CACHE_STORE);
      }
    };
  });
}

async function readCachedModel(): Promise<ArrayBuffer | null> {
  const db = await openModelCache();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(MODEL_CACHE_STORE, "readonly");
    const request = tx.objectStore(MODEL_CACHE_STORE).get(MODEL_CACHE_KEY);
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      resolve(request.result instanceof ArrayBuffer ? request.result : null);
    };
    tx.oncomplete = () => db.close();
    tx.onabort = tx.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

async function writeCachedModel(buffer: ArrayBuffer): Promise<void> {
  const db = await openModelCache();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(MODEL_CACHE_STORE, "readwrite");
    const store = tx.objectStore(MODEL_CACHE_STORE);
    store.delete("maia2-rapid-policy-value-v1");
    store.put(buffer, MODEL_CACHE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

async function fetchModelBuffer(
  onProgress?: (progress: Maia2InstallProgress) => void,
): Promise<ArrayBuffer> {
  if (!MAIA2_PUBLIC_ASSETS_AVAILABLE) {
    throw new Error(MAIA2_ASSETS_UNAVAILABLE_MESSAGE);
  }
  const response = await fetch(MODEL_URL);
  if (!response.ok) {
    throw new Error(`Failed to load Maia-3 model (${response.status})`);
  }

  const totalHeader = response.headers.get("Content-Length");
  const totalBytes = totalHeader ? Number.parseInt(totalHeader, 10) : null;
  const safeTotalBytes =
    totalBytes && Number.isFinite(totalBytes) ? totalBytes : null;

  if (!response.body) {
    const buffer = await response.arrayBuffer();
    onProgress?.({
      phase: "downloading-model",
      loadedBytes: buffer.byteLength,
      totalBytes: safeTotalBytes,
    });
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    chunks.push(value);
    loadedBytes += value.byteLength;
    onProgress?.({
      phase: "downloading-model",
      loadedBytes,
      totalBytes: safeTotalBytes,
    });
  }

  const buffer = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return buffer.buffer;
}

async function loadModelBuffer(
  onProgress?: (progress: Maia2InstallProgress) => void,
): Promise<ArrayBuffer> {
  onProgress?.({ phase: "checking", loadedBytes: 0, totalBytes: null });
  const cached = await readCachedModel();
  if (cached) {
    onProgress?.({
      phase: "ready",
      loadedBytes: cached.byteLength,
      totalBytes: cached.byteLength,
    });
    return cached;
  }
  const buffer = await fetchModelBuffer(onProgress);
  if (buffer.byteLength !== 10755519)
    throw Error("Maia download incomplete. Please retry.");
  onProgress?.({
    phase: "caching-model",
    loadedBytes: buffer.byteLength,
    totalBytes: buffer.byteLength,
  });
  await writeCachedModel(buffer.slice(0));
  return buffer;
}

export async function installMaia2BrowserAssets(
  onProgress?: (progress: Maia2InstallProgress) => void,
): Promise<void> {
  if (!MAIA2_PUBLIC_ASSETS_AVAILABLE) {
    throw new Error(MAIA2_ASSETS_UNAVAILABLE_MESSAGE);
  }
  const runtime = fetch(PRIMARY_WASM_URL, { cache: "force-cache" }).then(
    async (response) => {
      if (!response.ok) throw Error("Could not load the Maia runtime.");
      await response.arrayBuffer();
    },
  );
  const [model] = await Promise.all([loadModelBuffer(onProgress), runtime]);
  onProgress?.({ phase: "warming-runtime", loadedBytes: 0, totalBytes: null });

  onProgress?.({ phase: "verifying", loadedBytes: 0, totalBytes: null });
  await getMaia2BrowserEngine().warmup(
    {
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      eloSelf: 1500,
      eloOppo: 1500,
    },
    model,
  );
  onProgress?.({ phase: "ready", loadedBytes: 0, totalBytes: null });
}

export async function isMaia2BrowserModelCached(): Promise<boolean> {
  if (!MAIA2_PUBLIC_ASSETS_AVAILABLE) return false;
  // Avoid cloning the full model out of IndexedDB on every move.
  if (singleton?.hasSession()) return true;
  const db = await openModelCache();
  if (!db) return false;
  try {
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(MODEL_CACHE_STORE, "readonly");
      const request = tx.objectStore(MODEL_CACHE_STORE).getKey(MODEL_CACHE_KEY);
      request.onsuccess = () => resolve(request.result !== undefined);
      request.onerror = tx.onabort = () => resolve(false);
    });
  } finally {
    db.close();
  }
}

export class Maia2BrowserEngine {
  private ortPromise: Promise<typeof Ort> | null = null;
  private sessionPromise: Promise<Ort.InferenceSession> | null = null;

  hasSession(): boolean {
    return this.sessionPromise !== null;
  }

  async warmup(
    options: Maia2PredictOptions,
    installedModelBuffer: ArrayBuffer,
  ): Promise<void> {
    await this.loadSession(installedModelBuffer);
    await this.predict(options);
  }

  async predict(options: Maia2PredictOptions): Promise<Maia2Prediction> {
    const ort = await this.loadOrt();
    const session = await this.loadSession();
    const rating = (elo: number) =>
      new ort.Tensor(
        "float32",
        Float32Array.of(Number.isFinite(elo) ? elo : 1800),
        [1],
      );
    const results = await session.run({
      tokens: new ort.Tensor(
        "float32",
        maia3Tokens(options.fen, options.previous),
        [1, 64, 96],
      ),
      elo_self: rating(options.eloSelf),
      elo_oppo: rating(options.eloOppo),
    });
    const logits = results.logits_move?.data;
    if (!(logits instanceof Float32Array))
      throw Error("Maia-3 did not return move predictions.");
    return { moves: maia3Moves(options.fen, logits), winProbability: null };
  }

  async play(options: Maia2PlayOptions): Promise<Maia2Move | null> {
    const prediction = await this.predict(options);
    return sampleMaia2Move(prediction.moves, options);
  }

  private async loadOrt(): Promise<typeof Ort> {
    if (!this.ortPromise) {
      this.ortPromise = import("onnxruntime-web")
        .then((ort) => {
          ort.env.wasm.wasmPaths = ORT_WASM_BASE_URL;
          ort.env.wasm.numThreads = 1;
          return ort;
        })
        .catch((error) => {
          this.ortPromise = null;
          throw error;
        });
    }
    return this.ortPromise;
  }

  private async loadSession(
    installedModelBuffer?: ArrayBuffer,
  ): Promise<Ort.InferenceSession> {
    if (!MAIA2_PUBLIC_ASSETS_AVAILABLE) {
      throw new Error(MAIA2_ASSETS_UNAVAILABLE_MESSAGE);
    }
    if (!this.sessionPromise) {
      this.sessionPromise = this.loadOrt()
        .then(async (ort) => {
          const buffer = installedModelBuffer ?? (await loadModelBuffer());
          return ort.InferenceSession.create(buffer, {
            executionProviders: ["wasm"],
            graphOptimizationLevel: "basic",
          });
        })
        .catch((error) => {
          this.sessionPromise = null;
          throw error;
        });
    }
    return this.sessionPromise;
  }
}

export function getMaia2BrowserEngine(): Maia2BrowserEngine {
  singleton ??= new Maia2BrowserEngine();
  return singleton;
}

export async function warmMaia2BrowserEngineIfInstalled(
  options: Maia2PredictOptions,
): Promise<boolean> {
  if (!MAIA2_PUBLIC_ASSETS_AVAILABLE) return false;
  if (singleton?.hasSession()) return true;
  const installedModelBuffer = await readCachedModel();
  if (!installedModelBuffer) return false;
  await getMaia2BrowserEngine().warmup(options, installedModelBuffer);
  return true;
}
