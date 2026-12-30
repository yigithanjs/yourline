// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const cloudState = vi.hoisted(() => ({
  incrementError: false,
  rows: [] as Array<{
    attempts: number;
    bucket: number;
    outplayed: number;
    updatedAt: number;
    variant: "atomic" | "crazyhouse";
  }>,
  userId: null as string | null,
}));

vi.mock("@/lib/utils", () => ({ hasEnvVars: true }));
vi.mock("@/lib/auth/browser-client", () => ({
  readBrowserSessionUserId: vi.fn(async () => cloudState.userId),
}));
vi.mock("@/lib/api/rating-progress-client", () => ({
  fetchRatingProgress: vi.fn(async (scope: "atomic" | "crazyhouse") =>
    cloudState.rows
      .filter((row) => row.variant === scope)
      .map((row) => ({
        attempts: row.attempts,
        bucket: row.bucket,
        outplayed: row.outplayed,
        updatedAt: row.updatedAt,
      })),
  ),
  pushRatingProgress: vi.fn(async (
    scope: "atomic" | "crazyhouse",
    entries: Array<{ attempts: number; bucket: number; outplayed: number; updatedAt: number }>,
  ) => {
    for (const entry of entries) {
      const index = cloudState.rows.findIndex(
        (row) => row.variant === scope && row.bucket === entry.bucket,
      );
      const next = { ...entry, updatedAt: Date.now(), variant: scope };
      if (index >= 0) cloudState.rows[index] = next;
      else cloudState.rows.push(next);
    }
    return cloudState.rows
      .filter((row) => row.variant === scope)
      .map((row) => ({
        attempts: row.attempts,
        bucket: row.bucket,
        outplayed: row.outplayed,
        updatedAt: row.updatedAt,
      }));
  }),
  incrementRatingProgress: vi.fn(async (
    scope: "atomic" | "crazyhouse",
    input: { attemptsDelta: number; bucket: number; outplayedDelta: number },
  ) => {
    if (cloudState.incrementError) throw new Error("increment failed");
    const index = cloudState.rows.findIndex(
      (row) => row.variant === scope && row.bucket === input.bucket,
    );
    const current = index >= 0 ? cloudState.rows[index] : null;
    const next = {
      attempts: (current?.attempts ?? 0) + input.attemptsDelta,
      bucket: input.bucket,
      outplayed: (current?.outplayed ?? 0) + input.outplayedDelta,
      updatedAt: Date.now(),
      variant: scope,
    };
    if (index >= 0) cloudState.rows[index] = next;
    else cloudState.rows.push(next);
    return {
      attempts: next.attempts,
      bucket: next.bucket,
      outplayed: next.outplayed,
      updatedAt: next.updatedAt,
    };
  }),
}));

import {
  incrementVariantRatingSparringCloudProgress,
  syncVariantRatingSparringProgressWithCloud,
} from "@/lib/variants/variant-rating-sparring-cloud-progress";
import {
  readVariantRatingSparringProgress,
  recordVariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";

describe("generic variant Rating Sparring cloud progress", () => {
  beforeEach(() => {
    window.localStorage.clear();
    cloudState.rows = [];
    cloudState.incrementError = false;
    cloudState.userId = null;
  });

  it("keeps anonymous progress local", async () => {
    recordVariantRatingSparringProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
      variant: "crazyhouse",
    });

    const result = await syncVariantRatingSparringProgressWithCloud("crazyhouse");

    expect(result.authenticated).toBe(false);
    expect(result.entries).toHaveLength(1);
    expect(cloudState.rows).toHaveLength(0);
  });

  it("keeps progress from other devices' users and guests separate", async () => {
    const delta = {variant: "crazyhouse" as const, bucket:1500, attemptsDelta:4, outplayedDelta:2};
    recordVariantRatingSparringProgress(delta);
    recordVariantRatingSparringProgress(delta, "user-1");
    cloudState.userId = "user-2";
    await syncVariantRatingSparringProgressWithCloud("crazyhouse", "user-2");
    expect(cloudState.rows).toEqual([]);
    expect(readVariantRatingSparringProgress("crazyhouse", 1500, "user-1").attempts).toBe(4);
    expect(readVariantRatingSparringProgress("crazyhouse", 1500, "user-2").attempts).toBe(0);
  });

  it("syncs authenticated progress without mixing variants", async () => {
    cloudState.userId = "user-1";
    cloudState.rows.push({
      attempts: 8,
      bucket: 1500,
      outplayed: 2,
      updatedAt: Date.now(),
      variant: "atomic",
    });
    recordVariantRatingSparringProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
      variant: "crazyhouse",
    }, "user-1");

    await syncVariantRatingSparringProgressWithCloud("crazyhouse");
    await incrementVariantRatingSparringCloudProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 2,
      variant: "crazyhouse",
    });

    expect(readVariantRatingSparringProgress("crazyhouse", 1500, "user-1")).toMatchObject({
      attempts: 8,
      outplayed: 3,
    });
    expect(readVariantRatingSparringProgress("atomic", 1500, "user-1")).toMatchObject({
      attempts: 0,
      outplayed: 0,
    });
    expect(cloudState.rows.find((row) => row.variant === "atomic")).toMatchObject({
      attempts: 8,
      outplayed: 2,
    });
  });

  it("falls back to owner-only snapshot save when increment fails", async () => {
    cloudState.userId = "user-1";
    cloudState.incrementError = true;
    recordVariantRatingSparringProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
      variant: "crazyhouse",
    }, "user-1");

    const entry = await incrementVariantRatingSparringCloudProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
      variant: "crazyhouse",
    });

    expect(entry).toMatchObject({
      attempts: 4,
      bucket: 1500,
      outplayed: 1,
      variant: "crazyhouse",
    });
    expect(cloudState.rows).toHaveLength(1);
  });
});
