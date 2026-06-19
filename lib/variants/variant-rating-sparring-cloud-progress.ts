"use client";

import { readBrowserSessionUserId } from "@/lib/browser-auth-session";
import { RATING_SPARRING_BUCKETS } from "@/lib/rating-sparring-progress";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { hasEnvVars } from "@/lib/utils";
import {
  mergeVariantRatingSparringProgressEntries,
  readAllVariantRatingSparringProgress,
  type VariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";
import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";

type CloudVariantProgressRow = {
  attempts: number;
  bucket: number;
  outplayed: number;
  updated_at: string;
  variant: string;
};

function canSyncVariantProgress(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

function normalizeCloudRow(row: CloudVariantProgressRow): VariantRatingSparringProgress | null {
  const bucket = Number(row.bucket);
  const variant = row.variant === "atomic" || row.variant === "crazyhouse" ? row.variant : null;
  if (!variant || !RATING_SPARRING_BUCKETS.includes(bucket)) return null;
  const updatedAt = Date.parse(row.updated_at);
  return {
    attempts: Math.max(0, Math.floor(Number(row.attempts))),
    bucket,
    outplayed: Math.max(0, Math.floor(Number(row.outplayed))),
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
    variant,
  };
}

function logVariantProgressSyncWarning(message: string, error: unknown): void {
  if (process.env.NODE_ENV !== "production") {
    console.debug(`[variant-rating-sparring-cloud-progress] ${message}`, error);
  }
}

async function fetchCloudEntries(
  userId: string,
  variant: SupportedVariant,
): Promise<VariantRatingSparringProgress[]> {
  const supabase = createBrowserClient();
  const { data, error } = await supabase
    .from("user_variant_rating_sparring_progress")
    .select("variant, bucket, outplayed, attempts, updated_at")
    .eq("user_id", userId)
    .eq("variant", variant);
  if (error) throw error;
  return ((data ?? []) as CloudVariantProgressRow[])
    .map(normalizeCloudRow)
    .filter((entry): entry is VariantRatingSparringProgress => entry?.variant === variant);
}

async function pushLocalEntries(
  userId: string,
  variant: SupportedVariant,
  entries: VariantRatingSparringProgress[],
): Promise<void> {
  const rows = entries
    .filter((entry) => entry.variant === variant && RATING_SPARRING_BUCKETS.includes(entry.bucket))
    .filter((entry) => entry.outplayed > 0 || entry.attempts > 0)
    .map((entry) => ({
      attempts: Math.max(0, Math.floor(entry.attempts)),
      bucket: entry.bucket,
      outplayed: Math.min(
        Math.max(0, Math.floor(entry.outplayed)),
        Math.max(0, Math.floor(entry.attempts)),
      ),
      user_id: userId,
      variant,
    }));
  if (!rows.length) return;
  const supabase = createBrowserClient();
  const { error } = await supabase
    .from("user_variant_rating_sparring_progress")
    .upsert(rows, { onConflict: "user_id,variant,bucket" });
  if (error) throw error;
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
    const cloudEntries = await fetchCloudEntries(userId, variant);
    mergeVariantRatingSparringProgressEntries(cloudEntries);
    await pushLocalEntries(userId, variant, readAllVariantRatingSparringProgress(variant));
    const entries = await fetchCloudEntries(userId, variant);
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
    const supabase = createBrowserClient();
    const { data, error } = await supabase.rpc("increment_variant_rating_sparring_progress", {
      p_attempt_delta: Math.max(0, Math.floor(params.attemptsDelta)),
      p_bucket: params.bucket,
      p_outplayed_delta: Math.max(0, Math.floor(params.outplayedDelta)),
      p_variant: params.variant,
    });
    if (error) throw error;
    const rows = (data ?? []) as CloudVariantProgressRow[];
    const entry = rows[0] ? normalizeCloudRow(rows[0]) : null;
    if (entry) {
      mergeVariantRatingSparringProgressEntries([entry]);
      return entry;
    }
    await pushLocalEntries(userId, params.variant, readAllVariantRatingSparringProgress(params.variant));
    const entries = await fetchCloudEntries(userId, params.variant);
    mergeVariantRatingSparringProgressEntries(entries);
    return entries.find((candidate) => candidate.bucket === params.bucket) ?? null;
  } catch (error) {
    logVariantProgressSyncWarning("increment failed", error);
    try {
      await pushLocalEntries(userId, params.variant, readAllVariantRatingSparringProgress(params.variant));
      const entries = await fetchCloudEntries(userId, params.variant);
      mergeVariantRatingSparringProgressEntries(entries);
      return entries.find((candidate) => candidate.bucket === params.bucket) ?? null;
    } catch (fallbackError) {
      logVariantProgressSyncWarning("increment fallback sync failed", fallbackError);
      return null;
    }
  }
}
