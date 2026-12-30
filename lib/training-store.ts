/** Wait for commit, since a successful IndexedDB request can still be rolled back. */
export async function withTrainingStore<T>(
  open: () => Promise<IDBDatabase>,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await open();
  try {
    const tx = db.transaction("sets", mode);
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Training storage transaction aborted."));
    });
    const [result] = await Promise.all([run(tx.objectStore("sets")), committed]);
    return result;
  } finally {
    db.close();
  }
}

export type TrainingOwner = string | null;
type OwnedRecord = { ownerId?: TrainingOwner };

// Legacy sets predate account scoping. Keep them in the guest library.
// A signed-in queue may still refer to an exact position from a legacy set.
export function visibleTrainingSet(record: OwnedRecord, owner: TrainingOwner) {
  return (record.ownerId ?? null) === owner;
}

// Read and write in one transaction so an ID collision cannot replace a
// different account's game. A repeated login callback can save its own set again.
export function changeTrainingSet(
  store: IDBObjectStore,
  id: string,
  owner: TrainingOwner,
  value?: object,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = store.get(id);
    check.onerror = () => reject(check.error);
    check.onsuccess = () => {
      if (check.result && !visibleTrainingSet(check.result, owner)) {
        reject(new Error("This game belongs to a different library."));
        return;
      }
      try {
        const request = value ? store.put({ ...value, ownerId: owner }) : store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      } catch (error) {
        reject(error);
      }
    };
  });
}
