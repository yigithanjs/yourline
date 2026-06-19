import { readBrowserSessionUserId } from "@/lib/browser-auth-session";
import { hasEnvVars } from "@/lib/utils";

export type AnalysisMove = {
  san: string;
  from: string;
  to: string;
  promotion?: string | null;
};

export type AnalysisVariationLine = {
  id: string;
  moves: AnalysisMove[];
};

export type AnalysisVariationGroup = {
  anchorPly: number;
  lines: AnalysisVariationLine[];
};

export type AnalysisCursorState =
  | { kind: "mainline"; ply: number }
  | { kind: "variation"; anchorPly: number; lineId: string; step: number };

export type ComputerReviewLabel =
  | "best"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "blunder";

export type ComputerReviewEntry = {
  ply: number;
  label: ComputerReviewLabel;
  cpLoss: number;
  winDrop: number;
  moveAccuracy?: number;
  winPercentBefore?: number;
  winPercentAfter?: number;
  precisionWeight?: number;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  depthBefore: number;
  depthAfter: number;
  source: "computer_v1";
};

export type AnalysisSnapshot = {
  id: string;
  ownerUserId?: string | null;
  title: string;
  createdAt: number;
  updatedAt: number;
  rootFen: string;
  mainlineMoves: AnalysisMove[];
  variationGroups: Record<string, AnalysisVariationGroup>;
  annotations: Record<string, string>;
  cursor: AnalysisCursorState;
  orientation: "white" | "black";
  engineEnabled: boolean;
  analysisTargetDepth: number;
  analysisMoveTimeMs: number;
  computerReviewVersion?: 1;
  computerReviewByPly?: Record<string, ComputerReviewEntry>;
};

const DB_NAME = "yourline-analysis";
const DB_VERSION = 1;
const STORE = "snapshots";
const USER_ID_CACHE_TTL_MS = 15_000;

let cachedUserId: { value: string | null; expiresAt: number } | null = null;

function canResolveUserInRuntime(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

async function resolveCurrentUserId(): Promise<string | null> {
  if (!canResolveUserInRuntime()) return null;
  const now = Date.now();
  if (cachedUserId && cachedUserId.expiresAt > now) {
    return cachedUserId.value;
  }
  const userId = await readBrowserSessionUserId();
  cachedUserId = { value: userId, expiresAt: now + USER_ID_CACHE_TTL_MS };
  return userId;
}

function isSnapshotVisibleToUser(
  snapshot: AnalysisSnapshot,
  userId: string | null,
): boolean {
  if (!userId) return !snapshot.ownerUserId;
  if (!snapshot.ownerUserId) return false;
  return snapshot.ownerUserId === userId;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB is not available."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB."));
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
  });
}

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        run(store)
          .then(resolve)
          .catch(reject);
        tx.oncomplete = () => db.close();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
      }),
  );
}

export async function saveAnalysisSnapshot(snapshot: AnalysisSnapshot): Promise<void> {
  const userId = await resolveCurrentUserId();
  const scopedSnapshot: AnalysisSnapshot = {
    ...snapshot,
    ownerUserId: userId,
  };
  await withStore("readwrite", async (store) => {
    await new Promise<void>((resolve, reject) => {
      const request = store.put(scopedSnapshot);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Failed to save snapshot."));
    });
  });
}

export async function getAnalysisSnapshot(id: string): Promise<AnalysisSnapshot | null> {
  const userId = await resolveCurrentUserId();
  return withStore("readonly", async (store) => {
    return new Promise<AnalysisSnapshot | null>((resolve, reject) => {
      const request = store.get(id);
      request.onsuccess = () => {
        const result = request.result as AnalysisSnapshot | undefined;
        if (!result) {
          resolve(null);
          return;
        }
        resolve(isSnapshotVisibleToUser(result, userId) ? result : null);
      };
      request.onerror = () => reject(request.error ?? new Error("Failed to read snapshot."));
    });
  });
}

export async function listRecentAnalysisSnapshots(limit: number): Promise<AnalysisSnapshot[]> {
  const userId = await resolveCurrentUserId();
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  return withStore("readonly", async (store) => {
    return new Promise<AnalysisSnapshot[]>((resolve, reject) => {
      const results: AnalysisSnapshot[] = [];
      const index = store.index("updatedAt");
      const request = index.openCursor(null, "prev");
      request.onerror = () => reject(request.error ?? new Error("Failed to list snapshots."));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || results.length >= safeLimit) {
          resolve(results);
          return;
        }
        const snapshot = cursor.value as AnalysisSnapshot;
        if (isSnapshotVisibleToUser(snapshot, userId)) {
          results.push(snapshot);
        }
        cursor.continue();
      };
    });
  });
}

export async function deleteAnalysisSnapshot(id: string): Promise<void> {
  const userId = await resolveCurrentUserId();
  await withStore("readwrite", async (store) => {
    const snapshot = await new Promise<AnalysisSnapshot | null>((resolve, reject) => {
      const request = store.get(id);
      request.onsuccess = () => {
        const result = request.result as AnalysisSnapshot | undefined;
        resolve(result ?? null);
      };
      request.onerror = () => reject(request.error ?? new Error("Failed to read snapshot."));
    });

    if (!snapshot || !isSnapshotVisibleToUser(snapshot, userId)) {
      throw new Error("Snapshot not found.");
    }

    await new Promise<void>((resolve, reject) => {
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Failed to delete snapshot."));
    });
  });
}

export async function renameAnalysisSnapshot(id: string, title: string): Promise<void> {
  const userId = await resolveCurrentUserId();
  const normalized = title.trim();
  if (!normalized) {
    throw new Error("Title cannot be empty.");
  }

  await withStore("readwrite", async (store) => {
    const snapshot = await new Promise<AnalysisSnapshot | null>((resolve, reject) => {
      const request = store.get(id);
      request.onsuccess = () => {
        const result = request.result as AnalysisSnapshot | undefined;
        resolve(result ?? null);
      };
      request.onerror = () => reject(request.error ?? new Error("Failed to read snapshot."));
    });

    if (!snapshot || !isSnapshotVisibleToUser(snapshot, userId)) {
      throw new Error("Snapshot not found.");
    }

    const updated: AnalysisSnapshot = {
      ...snapshot,
      title: normalized,
      updatedAt: Date.now(),
    };

    await new Promise<void>((resolve, reject) => {
      const request = store.put(updated);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Failed to rename snapshot."));
    });
  });
}
