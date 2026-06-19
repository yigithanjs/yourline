import { parsePositionRow, type PositionRow } from "@/lib/position-row";

export type PgnTrainingStoredSet = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  source: "pgn" | "board" | "lichess";
  side: "white" | "black";
  positions: PositionRow[];
  ratingSparring?: {
    sampledRating: number;
    trainSide: "white" | "black";
    whiteRating: number;
    blackRating: number;
  } | null;
};

const DB_NAME = "yourline-pgn-training";
const DB_VERSION = 1;
const STORE = "sets";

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

export async function savePgnTrainingSet(set: PgnTrainingStoredSet): Promise<void> {
  await withStore("readwrite", async (store) => {
    await new Promise<void>((resolve, reject) => {
      const request = store.put(set);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Failed to save PGN training set."));
    });
  });
}

export async function listRecentPgnTrainingSets(limit: number): Promise<PgnTrainingStoredSet[]> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  return withStore("readonly", async (store) => {
    return new Promise<PgnTrainingStoredSet[]>((resolve, reject) => {
      const results: PgnTrainingStoredSet[] = [];
      const index = store.index("updatedAt");
      const request = index.openCursor(null, "prev");
      request.onerror = () => reject(request.error ?? new Error("Failed to list PGN training sets."));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || results.length >= safeLimit) {
          resolve(results);
          return;
        }
        results.push(cursor.value as PgnTrainingStoredSet);
        cursor.continue();
      };
    });
  });
}

export async function getPgnTrainingPositionsByIds(ids: string[]): Promise<PositionRow[]> {
  const wantedIds = new Set(ids.map((id) => id.trim()).filter(Boolean));
  if (wantedIds.size === 0) return [];

  return withStore("readonly", async (store) => {
    return new Promise<PositionRow[]>((resolve, reject) => {
      const byId = new Map<string, PositionRow>();
      const request = store.openCursor();
      request.onerror = () =>
        reject(request.error ?? new Error("Failed to read PGN training sets."));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || byId.size >= wantedIds.size) {
          resolve(
            ids
              .map((id) => byId.get(id))
              .filter((position): position is PositionRow => Boolean(position)),
          );
          return;
        }

        const set = cursor.value as Partial<PgnTrainingStoredSet>;
        if (Array.isArray(set.positions)) {
          for (const entry of set.positions) {
            const position = parsePositionRow(entry);
            if (position && wantedIds.has(position.id) && !byId.has(position.id)) {
              byId.set(position.id, position);
            }
          }
        }

        cursor.continue();
      };
    });
  });
}

export async function deletePgnTrainingSet(id: string): Promise<void> {
  await withStore("readwrite", async (store) => {
    await new Promise<void>((resolve, reject) => {
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Failed to delete PGN training set."));
    });
  });
}
