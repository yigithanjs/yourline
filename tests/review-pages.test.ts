import { afterEach, expect, it, vi } from "vitest";
import { createProgressionRepository } from "@/lib/server/progression/repository";
import { pushMergedSnapshotToCloud } from "@/lib/progression-cloud-sync-transport";
import type { MergeOutcome } from "@/lib/progression-cloud-sync-types";
import { createDomainSyncCursors } from "@/lib/progression-cloud-sync-metadata";

afterEach(() => vi.unstubAllGlobals());
const ids = Array.from({ length: 1801 }, (_, i) =>
  "10000000-0000-4000-8000-" + String(i).padStart(12, "0"));

it("reads through a smaller database row cap and scopes every page", async () => {
  const eq = vi.fn(), gte = vi.fn();
  const db = { from() {
    let cursor = "";
    return {
      select() { return this; },
      eq(key: string, value: string) { eq(key, value); return this; },
      gte(key: string, value: string) { gte(key, value); return this; },
      gt(_key: string, value: string) { cursor = value; return this; },
      order() { return this; },
      limit() {
        return { data: ids.filter(id => id > cursor).slice(0, 300).map(position_id => ({ position_id })) };
      },
    };
  }};
  const repo = createProgressionRepository(db as unknown as Parameters<typeof createProgressionRepository>[0]);
  const rows = await repo.loadWeakQueue("alice", "2026-12-29");
  expect(rows.map(row => row.position_id)).toEqual(ids);
  expect(eq.mock.calls).toEqual(Array(8).fill(["user_id", "alice"]));
  expect(gte.mock.calls).toEqual(Array(8).fill(["updated_at", "2026-12-29"]));
});

it("batches full uploads and keeps the queue cursor pending if any batch fails", async () => {
  const sent: string[] = [];
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    expect(new Headers(init.headers).get("X-Progression-Owner")).toBe("alice");
    expect(new TextEncoder().encode(String(init.body)).length).toBeLessThan(512 * 1024);
    const rows = JSON.parse(String(init.body)).snapshot.weakQueue;
    sent.push(...rows.map((row: { positionId: string }) => row.positionId));
    return Response.json({ affectedRows: rows.length, changedDomains: ["user_progress"],
      successfulDomains: sent.length === 800 ? ["user_progress"] : ["user_progress", "user_weak_queue"] });
  });
  vi.stubGlobal("fetch", fetchMock);
  const result = await pushMergedSnapshotToCloud({
    mergedProgress: {}, mergedTrainingPathProgress: { lessons: {} }, mergedDailyQuestHistory: { days: {} },
    mergedWeakQueue: ids.map(positionId => ({ positionId, updatedAt: 1000, fingerprintSlug: "x".repeat(200) })),
  } as unknown as MergeOutcome, { forceFull: true, sincePushAtByDomain: createDomainSyncCursors() }, undefined, "alice");
  expect(sent).toEqual(ids);
  expect(fetchMock).toHaveBeenCalledTimes(5);
  expect(result.successfulDomains).toEqual(["user_progress"]);
});
