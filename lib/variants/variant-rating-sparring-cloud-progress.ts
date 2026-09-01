"use client";

import {
  fetchRatingProgress,
  incrementRatingProgress,
  pushRatingProgress,
} from "@/lib/api/rating-progress-client";
import { readBrowserSessionUserId } from "@/lib/browser-auth-session";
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
): Promise<{
  authenticated: boolean;
  entries: VariantRatingSparringProgress[];
}> {
  if (!canSyncVariantProgress()) {
    return { authenticated: false, entries: readAllVariantRatingSparringProgress(variant) };
  }
  const userId = await readBrowserSessionUserId();
  if (!userId) {
    return { authenticated: false, entries: readAllVariantRatingSparringProgress(variant) };
  }
  try {
    mergeVariantRatingSparringProgressEntries(
      addVariant(variant, await fetchRatingProgress(variant)),
    );
    const cloudEntries = await pushRatingProgress(
      variant,
      withoutVariant(readAllVariantRatingSparringProgress(variant)),
    );
    const entries = addVariant(variant, cloudEntries);
    mergeVariantRatingSparringProgressEntries(entries);
    return { authenticated: true, entries };
  } catch (error) {
    logVariantProgressSyncWarning("sync failed", error);
    return { authenticated: true, entries: readAllVariantRatingSparringProgress(variant) };
  }
}

export async function incrementVariantRatingSparringCloudProgress(params: {
  attemptsDelta: number;
  bucket: number;
  outplayedDelta: number;
  variant: SupportedVariant;
}): Promise<VariantRatingSparringProgress | null> {
  if (!canSyncVariantProgress()) return null;
  const userId = await readBrowserSessionUserId();
  if (!userId) return null;
  try {
    const cloudEntry = await incrementRatingProgress(params.variant, {
      attemptsDelta: Math.max(0, Math.floor(params.attemptsDelta)),
      bucket: params.bucket,
      outplayedDelta: Math.max(0, Math.floor(params.outplayedDelta)),
    });
    const entry = cloudEntry ? { ...cloudEntry, variant: params.variant } : null;
    if (entry) mergeVariantRatingSparringProgressEntries([entry]);
    return entry;
  } catch (error) {
    logVariantProgressSyncWarning("increment failed", error);
    try {
      const cloudEntries = await pushRatingProgress(
        params.variant,
        withoutVariant(readAllVariantRatingSparringProgress(params.variant)),
      );
      const entries = addVariant(params.variant, cloudEntries);
      mergeVariantRatingSparringProgressEntries(entries);
      return entries.find((candidate) => candidate.bucket === params.bucket) ?? null;
    } catch (fallbackError) {
      logVariantProgressSyncWarning("increment fallback sync failed", fallbackError);
      return null;
    }
  }
}
