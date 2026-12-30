import { readTrainingPathProgress, recordTrainingPathLessonResult } from "@/lib/training-path-progress";
import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";
import { clearLocalAccountData } from "@/lib/local-account-storage";
import { removeWeakPosition } from "@/lib/training-spaced-repetition";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readBrowserSessionUserId } from "@/lib/auth/browser-client";
import { requestProgressionCloudSync, syncProgressionCloudNow } from "@/lib/progression-cloud-sync";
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
  expect(parseProgressionPushRequest(body)?.options.domains).toEqual(["user_weak_queue"]);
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

it("drops a delayed response after another tab changes storage before auth catches up", async () => {
  const fetchMock = vi.fn(async () => {
    ensureLocalProgressionScope("b");
    upsertWeakPosition({ positionId: remote, accuracy: 47 });
    return snapshot();
  });
  vi.stubGlobal("fetch", fetchMock);
  await expect(syncProgressionCloudNow()).rejects.toThrow("Account changed");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(readWeakPositionQueue().map(row => row.positionId)).toEqual([remote]);
});

it("recovers a failed review upload after logout, then forgets it when acknowledged", async () => {
  const upload = vi.fn().mockResolvedValueOnce(snapshot()).mockRejectedValueOnce(new TypeError("Offline"));
  vi.stubGlobal("fetch", upload);
  upsertWeakPosition({ positionId: remote, accuracy: 38 });
  upsertWeakPosition({ positionId: local, accuracy: 41 });
  await expect(syncProgressionCloudNow()).rejects.toThrow("Offline");
  clearLocalAccountData();
  expect(readWeakPositionQueue()).toEqual([]);
  ensureLocalProgressionScope("b");
  expect(readWeakPositionQueue()).toEqual([]);
  ensureLocalProgressionScope("a");
  expect(readWeakPositionQueue().map(row => row.positionId).sort()).toEqual([remote, local]);
  upload.mockResolvedValueOnce(snapshot()).mockResolvedValueOnce(Response.json({
    affectedRows: 1, changedDomains: ["user_weak_queue"], successfulDomains: ["user_weak_queue"],
  }));
  await new Promise(resolve => setTimeout(resolve, 3));
  await syncProgressionCloudNow();
  expect(JSON.parse(upload.mock.calls[3][1].body).snapshot.weakQueue.map(
    (item: { positionId: string }) => item.positionId,
  )).toEqual([remote]);
  clearLocalAccountData();
  ensureLocalProgressionScope("a");
  expect(readWeakPositionQueue().map(row => row.positionId)).toEqual([local]);
});

it("retains a pending removal in its own library and drops it on account deletion", () => {
  upsertWeakPosition({ positionId: remote, accuracy: 35 });
  removeWeakPosition(remote);
  ensureLocalProgressionScope("b");
  expect(readWeakPositionQueue({ includeDeleted: true })).toEqual([]);
  ensureLocalProgressionScope("a");
  expect(readWeakPositionQueue()).toEqual([]);
  expect(readWeakPositionQueue({ includeDeleted: true })[0].intervalDays).toBe(0);
  clearLocalAccountData({ deleting: true });
  ensureLocalProgressionScope("a");
  expect(readWeakPositionQueue({ includeDeleted: true })).toEqual([]);
});

it("keeps new reviews when the first storage write fails over a nonempty queue", () => {
  upsertWeakPosition({ positionId: remote, accuracy: 31 });
  const writes = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  try {
    upsertWeakPosition({ positionId: local, accuracy: 64 });
    expect(readWeakPositionQueue().map(row => row.positionId).sort()).toEqual([remote, local]);
  } finally { writes.mockRestore(); }
  ensureLocalProgressionScope("b");
  expect(readWeakPositionQueue()).toEqual([]);
  ensureLocalProgressionScope("a");
  expect(readWeakPositionQueue().map(row => row.positionId).sort()).toEqual([remote, local]);
});

it("retries a partial upload without another move and stops when all domains succeed", async () => {
  vi.useFakeTimers();
  try {
    const domains = ["user_progress", "user_lesson_stars", "user_weak_queue", "user_daily_quest_days"];
    const writes: string[] = [];
    const fetchMock = vi.fn(async (_: string, options: RequestInit) => {
      const result = await snapshot().json();
      if (options.method !== "PUT") return Response.json({ ...result, successfulDomains: domains });
      writes.push(JSON.parse(options.body as string).snapshot.weakQueue[0].positionId);
      return Response.json({ affectedRows: 1, changedDomains: [],
        successfulDomains: writes.length > 1 ? domains : domains.filter(d => d !== "user_weak_queue") });
    });
    vi.stubGlobal("fetch", fetchMock);
    upsertWeakPosition({ positionId: remote, accuracy: 55 });
    requestProgressionCloudSync(0);
    await vi.advanceTimersByTimeAsync(4999);
    expect(writes).toEqual([remote]);
    await vi.advanceTimersByTimeAsync(200000);
    expect(writes).toEqual([remote, remote]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  } finally { vi.useRealTimers(); }
});

it("does not wake an old account when a delayed retry fires after switching", async () => {
  vi.useFakeTimers();
  try {
    const fetchMock = vi.fn(async () => Response.json({ ...await snapshot().json(), successfulDomains: [] }));
    vi.stubGlobal("fetch", fetchMock);
    requestProgressionCloudSync(0);
    await vi.advanceTimersByTimeAsync(100);
    ensureLocalProgressionScope("b");
    await vi.advanceTimersByTimeAsync(6000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("yourline.progression.active-user.v1")).toBe("b");
  } finally { vi.useRealTimers(); }
});

it.each([[401, 1], [403, 1], [429, 1], [503, 4]])(
  "limits background requests after HTTP %i to %i attempts",
  async (status, attempts) => {
    vi.useFakeTimers();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const fetchMock = vi.fn(async () => Response.json({ error: "Unavailable" }, { status }));
      vi.stubGlobal("fetch", fetchMock);
      ensureLocalProgressionScope("a");
      requestProgressionCloudSync(0);
      await vi.advanceTimersByTimeAsync(600000);
      expect(fetchMock).toHaveBeenCalledTimes(attempts);
    } finally {
      warning.mockRestore();
      vi.useRealTimers();
    }
  },
);

it("recovers unsent Classic results and reviews only for the original login", () => {
  ensureLocalProgressionScope("a");
  const lessonId = TRAINING_PATH_LAUNCH_UNITS[0].lessons[0].id;
  recordTrainingPathLessonResult({ lessonId, accuracy: 98 });
  const result = recordTrainingPathLessonResult({ lessonId, accuracy: 42 });
  upsertWeakPosition({ positionId: remote, accuracy: 42 });
  ensureLocalProgressionScope("b");
  expect(readTrainingPathProgress().lessons).toEqual({});
  expect(readWeakPositionQueue()).toEqual([]);
  ensureLocalProgressionScope("a");
  expect(readTrainingPathProgress().lessons[lessonId]).toEqual(result);
  expect(readWeakPositionQueue()[0].positionId).toEqual(remote);
  clearLocalAccountData({ deleting: true });
  ensureLocalProgressionScope("a");
  expect(readTrainingPathProgress().lessons).toEqual({});
  expect(readWeakPositionQueue()).toEqual([]);
});
