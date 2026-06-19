import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";
import type {
  VariantRatingSparringMetadata,
  VariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-set";

type StoredVariantRatingSparringSet = {
  schemaVersion: 1;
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

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        run(tx.objectStore(STORE)).then(resolve).catch(reject);
        tx.oncomplete = () => db.close();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
      }),
  );
}

export async function saveVariantRatingSparringSet<
  TSet extends VariantRatingSparringSet<VariantRatingSparringMetadata>,
>(variant: SupportedVariant, set: TSet): Promise<void> {
  await withStore("readwrite", async (store) => {
    await new Promise<void>((resolve, reject) => {
      const record: StoredVariantRatingSparringSet = {
        schemaVersion: 1,
        set,
        updatedAt: Date.now(),
        variant,
      };
      const request = store.put(record);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Failed to save variant set."));
    });
  });
}

export async function listRecentVariantRatingSparringSets<
  TSet extends VariantRatingSparringSet<VariantRatingSparringMetadata>,
>(variant: SupportedVariant, limit: number): Promise<TSet[]> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  return withStore("readonly", async (store) => {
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
        if (record.schemaVersion === 1 && record.variant === variant) {
          results.push(record.set as TSet);
        }
        cursor.continue();
      };
    });
  });
}

export async function deleteVariantRatingSparringSet(id: string): Promise<void> {
  await withStore("readwrite", async (store) => {
    await new Promise<void>((resolve, reject) => {
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Failed to delete variant set."));
    });
  });
}
