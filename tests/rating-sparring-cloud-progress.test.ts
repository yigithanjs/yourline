// @vitest-environment jsdom

import { fetchRatingProgress, incrementRatingProgress, pushRatingProgress } from "@/lib/api/rating-progress-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cloudState = vi.hoisted(() => ({
  entries: [] as Array<{ attempts: number; bucket: number; outplayed: number; updatedAt: number }>,
  userId: null as string | null,
}));

vi.mock("@/lib/utils", () => ({ hasEnvVars: true }));
vi.mock("@/lib/auth/browser-client", () => ({
  readBrowserSessionUserId: vi.fn(async () => cloudState.userId),
}));
vi.mock("@/lib/api/rating-progress-client", () => ({
  fetchRatingProgress: vi.fn(async () => cloudState.entries),
  pushRatingProgress: vi.fn(async (_scope: string, entries: typeof cloudState.entries) => {
    cloudState.entries = entries.map((entry) => ({ ...entry, updatedAt: Date.now() }));
    return cloudState.entries;
  }),
  incrementRatingProgress: vi.fn(async (
    _scope: string,
    input: { attemptsDelta: number; bucket: number; outplayedDelta: number },
  ) => {
    const current = cloudState.entries.find((entry) => entry.bucket === input.bucket) ?? {
      attempts: 0,
      bucket: input.bucket,
      outplayed: 0,
      updatedAt: 0,
    };
    const next = {
      attempts: current.attempts + input.attemptsDelta,
      bucket: input.bucket,
      outplayed: current.outplayed + input.outplayedDelta,
      updatedAt: Date.now(),
    };
    cloudState.entries = [next];
    return next;
  }),
}));

import {
  incrementRatingSparringCloudProgress,
  syncRatingSparringProgressWithCloud,
} from "@/lib/rating-sparring-cloud-progress";
import {
  mergeRatingSparringProgressEntries,
  readRatingSparringProgress,
} from "@/lib/rating-sparring-progress";

describe("standard Rating Sparring cloud progress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    cloudState.entries = [];
    cloudState.userId = null;
  });

  it("keeps anonymous progress local", async () => {
    mergeRatingSparringProgressEntries([
      { attempts: 4, bucket: 1500, outplayed: 1, updatedAt: 1_000 },
    ]);
    const result = await syncRatingSparringProgressWithCloud();
    expect(result.authenticated).toBe(false);
    expect(cloudState.entries).toEqual([]);
  });

  it("never uploads guest totals or another account's pending progress", async () => {
    const row = { attempts: 20, bucket: 1500, outplayed: 8, updatedAt: 1000 };
    mergeRatingSparringProgressEntries([row]);
    cloudState.userId = "first";
    await syncRatingSparringProgressWithCloud("first");
    expect(cloudState.entries).toEqual([]);
    mergeRatingSparringProgressEntries([row], "first");
    cloudState.userId = "second";
    await syncRatingSparringProgressWithCloud("second");
    expect(cloudState.entries).toEqual([]);
    await incrementRatingSparringCloudProgress({attemptsDelta:1, bucket:1500, outplayedDelta:1}, "first");
    expect(cloudState.entries).toEqual([]);
    expect(readRatingSparringProgress(1500, "first").attempts).toBe(20);
    expect(readRatingSparringProgress(1500, "second").attempts).toBe(0);
    expect(readRatingSparringProgress(1500).attempts).toBe(20);
  });

  it("keeps a late response with the initiating account and skips an unchanged upload", async () => {
    let resolve!: (entries: typeof cloudState.entries) => void;
    vi.mocked(fetchRatingProgress).mockReturnValueOnce(new Promise(done => {resolve = done;}));
    cloudState.userId = "first";
    const sync = syncRatingSparringProgressWithCloud("first");
    await vi.waitFor(() => expect(fetchRatingProgress).toHaveBeenCalledWith("standard", undefined, "first"));
    cloudState.userId = "second";
    resolve([{ attempts: 12, bucket: 1500, outplayed: 7, updatedAt: 2000 }]);
    await sync;
    expect(readRatingSparringProgress(1500, "second").attempts).toBe(0);
    expect(readRatingSparringProgress(1500, "first").attempts).toBe(12);
    expect(pushRatingProgress).not.toHaveBeenCalled();
  });

  it("does not upload a completed game twice if it finishes during the initial pull", async () => {
    cloudState.userId = "alice";
    let release!: () => void;
    vi.mocked(fetchRatingProgress).mockImplementationOnce(() => new Promise(resolve => {
      release = () => resolve([]);
    }));
    const initial = syncRatingSparringProgressWithCloud("alice");
    await vi.waitFor(() => expect(fetchRatingProgress).toHaveBeenCalledTimes(1));
    mergeRatingSparringProgressEntries([{bucket: 1500, attempts: 4, outplayed: 2, updatedAt: 1}], "alice");
    const increment = incrementRatingSparringCloudProgress({bucket: 1500, attemptsDelta: 4, outplayedDelta: 2}, "alice");
    release();
    await Promise.all([initial, increment]);
    expect(pushRatingProgress).not.toHaveBeenCalled();
    expect(cloudState.entries[0]).toMatchObject({attempts: 4, outplayed: 2});
  });

  it("waits for a pending increment before reconciling a later snapshot", async () => {
    cloudState.userId = "alice";
    let release!: () => void;
    const entry = {bucket: 1500, attempts: 4, outplayed: 1, updatedAt: 3};
    vi.mocked(incrementRatingProgress).mockImplementationOnce(() => new Promise(resolve => {
      release = () => { cloudState.entries = [entry]; resolve(entry); };
    }));
    mergeRatingSparringProgressEntries([entry], "alice");
    const increment = incrementRatingSparringCloudProgress({bucket: 1500, attemptsDelta: 4, outplayedDelta: 1}, "alice");
    await vi.waitFor(() => expect(incrementRatingProgress).toHaveBeenCalledTimes(1));
    const sync = syncRatingSparringProgressWithCloud("alice");
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fetchRatingProgress).not.toHaveBeenCalled();
    release();
    await Promise.all([increment, sync]);
    expect(pushRatingProgress).not.toHaveBeenCalled();
  });

  it("merges a snapshot and applies server-side increments", async () => {
    cloudState.userId = "session-user";
    cloudState.entries = [
      { attempts: 8, bucket: 1500, outplayed: 2, updatedAt: 2_000 },
    ];
    mergeRatingSparringProgressEntries([
      { attempts: 4, bucket: 1500, outplayed: 1, updatedAt: 1_000 },
    ]);

    await syncRatingSparringProgressWithCloud();
    await incrementRatingSparringCloudProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 2,
    });

    expect(readRatingSparringProgress(1500, "session-user")).toMatchObject({
      attempts: 12,
      outplayed: 4,
    });
  });
});
