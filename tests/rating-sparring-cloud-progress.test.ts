// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const cloudState = vi.hoisted(() => ({
  entries: [] as Array<{ attempts: number; bucket: number; outplayed: number; updatedAt: number }>,
  userId: null as string | null,
}));

vi.mock("@/lib/utils", () => ({ hasEnvVars: true }));
vi.mock("@/lib/browser-auth-session", () => ({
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

    expect(readRatingSparringProgress(1500)).toMatchObject({
      attempts: 12,
      outplayed: 4,
    });
  });
});
