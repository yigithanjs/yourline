import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  deletePgnTrainingSet, getPgnTrainingPositionsByIds, listRecentPgnTrainingSets,
  savePgnTrainingSet, type PgnTrainingStoredSet,
} from "@/lib/pgn-training-storage";
import {
  deleteVariantRatingSparringSet, listRecentVariantRatingSparringSets, saveVariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-storage";
import { ensureLocalProgressionScope } from "@/lib/progression-cloud-sync-metadata";
import { clearLocalAccountData } from "@/lib/local-account-storage";
import { readWeakPositionQueue, upsertWeakPosition } from "@/lib/training-spaced-repetition";

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  localStorage.clear();
});
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

const game = (id: string, updatedAt: number) => ({
  id, title: id, createdAt: 1, updatedAt, source: "pgn", side: "white",
  positions: [{ id: "pgn-training:" + id, fen: "8/8/8/8/8/8/1k6/7K w - - 0 1",
    starting_eval: null, difficulty: null, tags: null, opponent_name: null, master_name: null,
    phase: "endgame", player_color: "white", master_line: [] }],
} as PgnTrainingStoredSet);

it("filters before limiting and guards reads, overwrites and deletion across accounts", async () => {
  await savePgnTrainingSet(game("a", 1), "alice");
  await savePgnTrainingSet(game("b", 2), "bob");
  await savePgnTrainingSet(game("c", 3), null);
  expect((await listRecentPgnTrainingSets(1, "imports", "alice")).map(r => r.id)).toEqual(["a"]);
  expect((await listRecentPgnTrainingSets(5, "imports", null)).map(r => r.id)).toEqual(["c"]);
  await expect(deletePgnTrainingSet("a", null)).rejects.toThrow("different library");
  await expect(savePgnTrainingSet(game("a", 4), "bob")).rejects.toThrow("different library");
  const ids = ["a", "b", "c"].map(id => "pgn-training:" + id);
  expect((await getPgnTrainingPositionsByIds(ids, "alice")).map(row => row.id)).toEqual([ids[0]]);
  await deletePgnTrainingSet("a", "alice");
  expect(await listRecentPgnTrainingSets(5, "imports", "alice")).toEqual([]);
  expect(await listRecentPgnTrainingSets(5, "imports", "bob")).toHaveLength(1);
});

it("keeps pre-account sets in the guest library and resolves existing exact review references", async () => {
  await listRecentPgnTrainingSets(1, "imports", null);
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("yourline-pgn-training", 1);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("sets", "readwrite");
      tx.objectStore("sets").put(game("old", 1));
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
    };
  });
  expect(await listRecentPgnTrainingSets(5, "imports", null)).toHaveLength(1);
  expect(await listRecentPgnTrainingSets(5, "imports", "bob")).toEqual([]);
  expect(await getPgnTrainingPositionsByIds(["pgn-training:old"], "alice")).toHaveLength(1);
});

it.each(["atomic", "crazyhouse"] as const)("isolates %s recent games", async variant => {
  const set = { id: variant } as Parameters<typeof saveVariantRatingSparringSet>[1];
  await saveVariantRatingSparringSet(variant, set, "alice");
  expect(await listRecentVariantRatingSparringSets(variant, 5, "bob")).toEqual([]);
  expect(await listRecentVariantRatingSparringSets(variant, 5, null)).toEqual([]);
  await expect(deleteVariantRatingSparringSet(set.id, "bob")).rejects.toThrow();
  expect(await listRecentVariantRatingSparringSets(variant, 5, "alice")).toEqual([set]);
  await deleteVariantRatingSparringSet(set.id, "alice");
  expect(await listRecentVariantRatingSparringSets(variant, 5, "alice")).toEqual([]);
});

it("restores only local review schedules to their original account after logout", () => {
  ensureLocalProgressionScope("alice");
  upsertWeakPosition({ positionId: "pgn-training:1:alice", accuracy: 40 });
  upsertWeakPosition({ positionId: "10000000-0000-4000-8000-000000000001", accuracy: 42 });
  const [review] = readWeakPositionQueue().filter(row => row.positionId.startsWith("pgn-training:"));
  // The server has acknowledged the UUID, whereas imported positions stay local.
  localStorage.setItem("yourline.progression.sync-meta.v1", JSON.stringify({
    lastPushAtByDomain: { user_weak_queue: Date.now() + 1 },
  }));
  clearLocalAccountData();
  expect(readWeakPositionQueue()).toEqual([]);
  ensureLocalProgressionScope("bob");
  expect(readWeakPositionQueue()).toEqual([]);
  upsertWeakPosition({ positionId: "pgn-training:2:bob", accuracy: 45 });
  ensureLocalProgressionScope("alice");
  expect(readWeakPositionQueue()).toEqual([review]);
  clearLocalAccountData({ deleting: true });
  ensureLocalProgressionScope("alice");
  expect(readWeakPositionQueue()).toEqual([]);
  ensureLocalProgressionScope("bob");
  expect(readWeakPositionQueue().map(row => row.positionId)).toEqual(["pgn-training:2:bob"]);
});
