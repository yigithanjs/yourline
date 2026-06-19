// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const cloudState = vi.hoisted(() => ({
  rpcError: false,
  rows: [] as Array<{
    attempts: number;
    bucket: number;
    outplayed: number;
    updated_at: string;
    user_id: string;
    variant: string;
  }>,
  userId: null as string | null,
}));

vi.mock("@/lib/utils", () => ({ hasEnvVars: true }));
vi.mock("@/lib/browser-auth-session", () => ({
  readBrowserSessionUserId: vi.fn(async () => cloudState.userId),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      select: () => {
        const filters: Record<string, unknown> = {};
        const query = {
          eq(key: string, value: unknown) {
            filters[key] = value;
            return query;
          },
          then(resolve: (value: unknown) => void) {
            resolve({
              data: cloudState.rows.filter((row) =>
                Object.entries(filters).every(([key, value]) => row[key as keyof typeof row] === value),
              ),
              error: null,
            });
          },
        };
        return query;
      },
      upsert: async (
        rows: typeof cloudState.rows,
      ) => {
        for (const row of rows) {
          const index = cloudState.rows.findIndex(
            (current) =>
              current.user_id === row.user_id &&
              current.variant === row.variant &&
              current.bucket === row.bucket,
          );
          const next = { ...row, updated_at: new Date().toISOString() };
          if (index >= 0) cloudState.rows[index] = next;
          else cloudState.rows.push(next);
        }
        return { error: null };
      },
    }),
    rpc: async (
      _name: string,
      params: {
        p_attempt_delta: number;
        p_bucket: number;
        p_outplayed_delta: number;
        p_variant: string;
      },
    ) => {
      if (cloudState.rpcError) return { data: null, error: new Error("rpc failed") };
      const index = cloudState.rows.findIndex(
        (row) =>
          row.user_id === cloudState.userId &&
          row.variant === params.p_variant &&
          row.bucket === params.p_bucket,
      );
      const current = index >= 0 ? cloudState.rows[index] : null;
      const next = {
        attempts: (current?.attempts ?? 0) + params.p_attempt_delta,
        bucket: params.p_bucket,
        outplayed: (current?.outplayed ?? 0) + params.p_outplayed_delta,
        updated_at: new Date().toISOString(),
        user_id: cloudState.userId ?? "",
        variant: params.p_variant,
      };
      if (index >= 0) cloudState.rows[index] = next;
      else cloudState.rows.push(next);
      return { data: [next], error: null };
    },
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
    cloudState.rpcError = false;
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

  it("syncs authenticated progress without mixing variants", async () => {
    cloudState.userId = "user-1";
    cloudState.rows.push({
      attempts: 8,
      bucket: 1500,
      outplayed: 2,
      updated_at: new Date().toISOString(),
      user_id: "user-1",
      variant: "atomic",
    });
    recordVariantRatingSparringProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
      variant: "crazyhouse",
    });

    await syncVariantRatingSparringProgressWithCloud("crazyhouse");
    await incrementVariantRatingSparringCloudProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 2,
      variant: "crazyhouse",
    });

    expect(readVariantRatingSparringProgress("crazyhouse", 1500)).toMatchObject({
      attempts: 8,
      outplayed: 3,
    });
    expect(readVariantRatingSparringProgress("atomic", 1500)).toMatchObject({
      attempts: 0,
      outplayed: 0,
    });
    expect(cloudState.rows.find((row) => row.variant === "atomic")).toMatchObject({
      attempts: 8,
      outplayed: 2,
    });
  });

  it("falls back to owner-only upsert when the increment RPC fails", async () => {
    cloudState.userId = "user-1";
    cloudState.rpcError = true;
    recordVariantRatingSparringProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
      variant: "crazyhouse",
    });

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
