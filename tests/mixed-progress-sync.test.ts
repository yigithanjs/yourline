import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readBrowserSessionUserId } from "@/lib/auth/browser-client";
import { syncProgressionCloudNow } from "@/lib/progression-cloud-sync";
import { ensureLocalProgressionScope } from "@/lib/progression-cloud-sync-metadata";
import { parseProgressionPushRequest } from "@/lib/server/progression/validation";
import { readWeakPositionQueue, upsertWeakPosition } from "@/lib/training-spaced-repetition";

vi.mock("@/lib/utils", async (original) => ({ ...await original<object>(), hasEnvVars: true }));
vi.mock("@/lib/auth/browser-client", () => ({ readBrowserSessionUserId: vi.fn() }));

const local = "pgn-training:42:test";
const remote = "10000000-0000-4000-8000-000000000001";
function snapshot() {
  return Response.json({
    snapshot: { dailyQuestDays: [], lessonStars: [], progress: null, weakQueue: [] },
    successfulDomains: ["user_weak_queue"],
  });
}
beforeEach(() => {
  window.localStorage.clear();
  ensureLocalProgressionScope("a");
  vi.mocked(readBrowserSessionUserId).mockResolvedValue("a");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("includes a review made during a pull and keeps local PGNs out of the validated push", async () => {
  upsertWeakPosition({ positionId: local, accuracy: 42 });
  const fetchMock = vi.fn().mockImplementationOnce(async () => {
    upsertWeakPosition({ positionId: remote, accuracy: 63 });
    return snapshot();
  }).mockResolvedValueOnce(Response.json({ affectedRows: 1, changedDomains: [],
    successfulDomains: ["user_weak_queue"] }));
  vi.stubGlobal("fetch", fetchMock);
  await syncProgressionCloudNow();
  const body = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(parseProgressionPushRequest(body)?.snapshot.weakQueue.map((row) => row.positionId)).toEqual([remote]);
  expect(readWeakPositionQueue().map((row) => row.positionId).sort()).toEqual([remote, local]);
});

it("discards the pull if the active account changes before merge", async () => {
  const fetchMock = vi.fn().mockImplementation(async () => {
    vi.mocked(readBrowserSessionUserId).mockResolvedValue("b");
    return snapshot();
  });
  vi.stubGlobal("fetch", fetchMock);
  await expect(syncProgressionCloudNow()).rejects.toThrow("Account changed");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
