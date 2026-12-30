import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readBrowserSessionUserId } from "@/lib/auth/browser-client";
import {
  deleteAnalysisSnapshot, getAnalysisSnapshot, listRecentAnalysisSnapshots,
  renameAnalysisSnapshot, saveAnalysisSnapshot, type AnalysisSnapshot,
} from "@/lib/analysis-board-storage";

vi.mock("@/lib/utils", () => ({ hasEnvVars: true }));
vi.mock("@/lib/auth/browser-client", () => ({ readBrowserSessionUserId: vi.fn() }));

const sample: AnalysisSnapshot = {
  id: "first", title: "My analysis", createdAt: 1, updatedAt: 1,
  rootFen: "8/8/8/8/8/8/1k6/7K w - - 0 1", mainlineMoves: [], variationGroups: {},
  annotations: {}, cursor: { kind: "mainline", ply: 0 }, orientation: "white",
  engineEnabled: false, analysisTargetDepth: 14, analysisMoveTimeMs: 500,
};

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.mocked(readBrowserSessionUserId).mockResolvedValue("alice");
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("switches libraries immediately and refuses stale copies or colliding IDs", async () => {
  await saveAnalysisSnapshot(sample);
  const original = await getAnalysisSnapshot(sample.id);
  expect(original?.ownerUserId).toBe("alice");
  for (const owner of ["bob", null]) {
    vi.mocked(readBrowserSessionUserId).mockResolvedValue(owner);
    expect(await listRecentAnalysisSnapshots(10)).toEqual([]);
    expect(await getAnalysisSnapshot(sample.id)).toBeNull();
    await expect(saveAnalysisSnapshot({ ...original!, id: "copy" })).rejects.toThrow("Account changed");
    await expect(saveAnalysisSnapshot(sample)).rejects.toThrow();
    await expect(renameAnalysisSnapshot(sample.id, "test")).rejects.toThrow();
    await expect(deleteAnalysisSnapshot(sample.id)).rejects.toThrow();
  }
  vi.mocked(readBrowserSessionUserId).mockResolvedValue("alice");
  expect(await getAnalysisSnapshot(sample.id)).toEqual(original);
  await renameAnalysisSnapshot(sample.id, "New title");
  expect((await listRecentAnalysisSnapshots(1))[0].title).toBe("New title");
  await deleteAnalysisSnapshot(sample.id);
  expect(await getAnalysisSnapshot(sample.id)).toBeNull();
});

it("reports a failed commit even if the write request succeeded", async () => {
  const add = IDBObjectStore.prototype.add;
  vi.spyOn(IDBObjectStore.prototype, "add").mockImplementationOnce(function (
    this: IDBObjectStore, value, key,
  ) {
    const request = add.call(this, value, key);
    request.addEventListener("success", () => this.transaction.abort());
    return request;
  });
  await expect(saveAnalysisSnapshot(sample)).rejects.toThrow();
  expect(await getAnalysisSnapshot(sample.id)).toBeNull();
});
