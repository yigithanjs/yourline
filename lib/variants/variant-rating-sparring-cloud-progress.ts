"use client";
import { queueRatingSync } from "@/lib/rating-progress-queue";

import {
  fetchRatingProgress,
  incrementRatingProgress,
  pushRatingProgress,
} from "@/lib/api/rating-progress-client";
import { readBrowserSessionUserId } from "@/lib/auth/browser-client";
import { pendingRatingProgress } from "@/lib/rating-sparring-progress";
import { hasEnvVars } from "@/lib/utils";
import {
  mergeVariantRatingSparringProgressEntries,
  readAllVariantRatingSparringProgress,
  type VariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";
import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";

function canSyncVariantProgress(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

function logVariantProgressSyncWarning(message: string, error: unknown): void {
  if (process.env.NODE_ENV !== "production") {
    console.debug(`[variant-rating-sparring-cloud-progress] ${message}`, error);
  }
}

function addVariant(
  variant: SupportedVariant,
  entries: Array<{ attempts: number; bucket: number; outplayed: number; updatedAt: number }>,
): VariantRatingSparringProgress[] {
  return entries.map((entry) => ({ ...entry, variant }));
}

function withoutVariant(entries: VariantRatingSparringProgress[]) {
  return entries.map(({ attempts, bucket, outplayed, updatedAt }) => ({
    attempts,
    bucket,
    outplayed,
    updatedAt,
  }));
}

export async function syncVariantRatingSparringProgressWithCloud(
  variant: SupportedVariant,
  owner?: string | null,
): Promise<{
  authenticated: boolean;
  entries: VariantRatingSparringProgress[];
}> {
  if (!canSyncVariantProgress()) {
    return { authenticated: false, entries: readAllVariantRatingSparringProgress(variant) };
  }
  // Capture before awaiting auth or the network. Subsequent plays have their own increment.
  const snapshot = owner ? withoutVariant(readAllVariantRatingSparringProgress(variant, owner)) : null;
  const userId = await readBrowserSessionUserId();
  if (!userId || (owner !== undefined && owner !== userId)) {
    return { authenticated: false, entries: readAllVariantRatingSparringProgress(variant) };
  }
  const local = snapshot ?? withoutVariant(readAllVariantRatingSparringProgress(variant, userId));
  return queueRatingSync(userId, variant, async () => {
    try {
      const remote = await fetchRatingProgress(variant, undefined, userId);
      mergeVariantRatingSparringProgressEntries(addVariant(variant, remote), userId);
      const pending = pendingRatingProgress(local, remote);
      if (!pending.length) return { authenticated: true, entries: addVariant(variant, remote) };
      const cloudEntries = await pushRatingProgress(variant, pending, undefined, userId);
      const entries = addVariant(variant, cloudEntries);
      mergeVariantRatingSparringProgressEntries(entries, userId);
      return { authenticated: true, entries };
    } catch (error) {
      logVariantProgressSyncWarning("sync failed", error);
      return { authenticated: true, entries: readAllVariantRatingSparringProgress(variant, userId) };
    }
  });
}

export async function incrementVariantRatingSparringCloudProgress(params: {
  attemptsDelta: number;
  bucket: number;
  outplayedDelta: number;
  variant: SupportedVariant;
}, owner?: string | null): Promise<VariantRatingSparringProgress | null> {
  if (!canSyncVariantProgress()) return null;
  const userId = await readBrowserSessionUserId();
  if (!userId || (owner !== undefined && owner !== userId)) return null;
  return queueRatingSync(userId, params.variant, async () => {
    try {
      const cloudEntry = await incrementRatingProgress(params.variant, {
        attemptsDelta: Math.max(0, Math.floor(params.attemptsDelta)),
        bucket: params.bucket,
        outplayedDelta: Math.max(0, Math.floor(params.outplayedDelta)),
      }, undefined, userId);
      const entry = cloudEntry ? { ...cloudEntry, variant: params.variant } : null;
      if (entry) mergeVariantRatingSparringProgressEntries([entry], userId);
      return entry;
    } catch (error) {
      logVariantProgressSyncWarning("increment failed", error);
      try {
        const cloudEntries = await pushRatingProgress(
          params.variant,
          withoutVariant(readAllVariantRatingSparringProgress(params.variant, userId)),
          undefined, userId,
        );
        const entries = addVariant(params.variant, cloudEntries);
        mergeVariantRatingSparringProgressEntries(entries, userId);
        return entries.find((candidate) => candidate.bucket === params.bucket) ?? null;
      } catch (fallbackError) {
        logVariantProgressSyncWarning("increment fallback sync failed", fallbackError);
        return null;
      }
    }
  });
}
