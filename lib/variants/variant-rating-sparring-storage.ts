import { withTrainingStore, visibleTrainingSet, changeTrainingSet, type TrainingOwner } from "@/lib/training-store";
import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";
import type {
  VariantRatingSparringMetadata,
  VariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-set";

type StoredVariantRatingSparringSet = {
  schemaVersion: 1;
  ownerId?: TrainingOwner;
  set: VariantRatingSparringSet<VariantRatingSparringMetadata>;
  updatedAt: number;
  variant: SupportedVariant;
};

const DB_NAME = "yourline-variant-rating-sparring";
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
        const store = db.createObjectStore(STORE, { keyPath: "set.id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
  });
}

export async function saveVariantRatingSparringSet<
  TSet extends VariantRatingSparringSet<VariantRatingSparringMetadata>,
>(variant: SupportedVariant, set: TSet, owner: TrainingOwner): Promise<void> {
  await withTrainingStore(openDb, "readwrite", (store) =>
    changeTrainingSet(store, set.id, owner, { schemaVersion: 1, set, updatedAt: Date.now(), variant }),
  );
}

export async function listRecentVariantRatingSparringSets<
  TSet extends VariantRatingSparringSet<VariantRatingSparringMetadata>,
>(variant: SupportedVariant, limit: number, owner: TrainingOwner): Promise<TSet[]> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  return withTrainingStore(openDb, "readonly", async (store) => {
    return new Promise<TSet[]>((resolve, reject) => {
      const results: TSet[] = [];
      const request = store.index("updatedAt").openCursor(null, "prev");
      request.onerror = () => reject(request.error ?? new Error("Failed to list variant sets."));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || results.length >= safeLimit) {
          resolve(results);
          return;
        }
        const record = cursor.value as StoredVariantRatingSparringSet;
        if (visibleTrainingSet(record, owner) && record.schemaVersion === 1 && record.variant === variant) {
          results.push(record.set as TSet);
        }
        cursor.continue();
      };
    });
  });
}

export async function deleteVariantRatingSparringSet(id: string, owner: TrainingOwner): Promise<void> {
  await withTrainingStore(openDb, "readwrite", (store) => changeTrainingSet(store, id, owner));
}
