import { withTrainingStore, visibleTrainingSet, changeTrainingSet, type TrainingOwner } from "@/lib/training-store";
import { parsePositionRow, type PositionRow } from "@/lib/position-row";

export type PgnTrainingStoredSet = {
  id: string;
  ownerId?: TrainingOwner;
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

export async function savePgnTrainingSet(set: PgnTrainingStoredSet, owner: TrainingOwner): Promise<void> {
  await withTrainingStore(openDb, "readwrite", (store) =>
    changeTrainingSet(store, set.id, owner, set),
  );
}

export async function listRecentPgnTrainingSets(limit: number, kind: "sparring" | "imports", owner: TrainingOwner): Promise<PgnTrainingStoredSet[]> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  return withTrainingStore(openDb, "readonly", async (store) => {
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
        const set = cursor.value as PgnTrainingStoredSet;
        if (visibleTrainingSet(set, owner) && Boolean(set.ratingSparring) === (kind === "sparring")) results.push(set);
        cursor.continue();
      };
    });
  });
}

export async function getPgnTrainingPositionsByIds(ids: string[], owner: TrainingOwner): Promise<PositionRow[]> {
  const wantedIds = new Set(ids.map((id) => id.trim()).filter(Boolean));
  if (wantedIds.size === 0) return [];

  return withTrainingStore(openDb, "readonly", async (store) => {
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
        if ((set.ownerId === undefined || visibleTrainingSet(set, owner)) && Array.isArray(set.positions)) {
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

export async function deletePgnTrainingSet(id: string, owner: TrainingOwner): Promise<void> {
  await withTrainingStore(openDb, "readwrite", (store) => changeTrainingSet(store, id, owner));
}
