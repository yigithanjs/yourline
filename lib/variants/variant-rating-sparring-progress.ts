"use client";

import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";

const VARIANT_PROGRESS_KEY = "yourline.ratingSparring.variantProgress.v1";
const LEGACY_ATOMIC_PROGRESS_KEY = "yourline.ratingSparring.atomicProgress.v1";

export type VariantRatingSparringProgress = {
  attempts: number;
  bucket: number;
  outplayed: number;
  updatedAt: number;
  variant: SupportedVariant;
};

type StoredVariantProgress = Record<string, VariantRatingSparringProgress>;

function entryKey(variant: SupportedVariant, bucket: number): string {
  return `${variant}:${bucket}`;
}

export function createEmptyVariantRatingSparringProgress(
  variant: SupportedVariant,
  bucket: number,
): VariantRatingSparringProgress {
  return { attempts: 0, bucket, outplayed: 0, updatedAt: 0, variant };
}

function normalizeEntry(
  value: unknown,
  fallbackVariant?: SupportedVariant,
): VariantRatingSparringProgress | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const variant = row.variant === "atomic" || row.variant === "crazyhouse"
    ? row.variant
    : fallbackVariant;
  const bucket = Number(row.bucket);
  const attempts = Number(row.attempts);
  const outplayed = Number(row.outplayed);
  const updatedAt = Number(row.updatedAt);
  if (
    !variant ||
    !Number.isFinite(bucket) ||
    !Number.isFinite(attempts) ||
    !Number.isFinite(outplayed) ||
    !Number.isFinite(updatedAt)
  ) {
    return null;
  }
  return {
    attempts: Math.max(0, Math.floor(attempts)),
    bucket,
    outplayed: Math.max(0, Math.floor(outplayed)),
    updatedAt,
    variant,
  };
}

function readMap(owner: string | null): StoredVariantProgress {
  if (typeof window === "undefined") return {};
  const next: StoredVariantProgress = {};
  try {
    const value = JSON.parse(window.localStorage.getItem(owner ? VARIANT_PROGRESS_KEY + ":" + owner : VARIANT_PROGRESS_KEY) ?? "{}") as unknown;
    if (value && typeof value === "object") {
      for (const entry of Object.values(value as Record<string, unknown>)) {
        const normalized = normalizeEntry(entry);
        if (normalized) next[entryKey(normalized.variant, normalized.bucket)] = normalized;
      }
    }
    if (owner) return next;
    const legacy = JSON.parse(window.localStorage.getItem(LEGACY_ATOMIC_PROGRESS_KEY) ?? "{}") as unknown;
    if (legacy && typeof legacy === "object") {
      for (const entry of Object.values(legacy as Record<string, unknown>)) {
        const normalized = normalizeEntry(entry, "atomic");
        if (!normalized) continue;
        const key = entryKey("atomic", normalized.bucket);
        const current = next[key];
        next[key] = current
          ? {
              ...normalized,
              attempts: Math.max(current.attempts, normalized.attempts),
              outplayed: Math.max(current.outplayed, normalized.outplayed),
              updatedAt: Math.max(current.updatedAt, normalized.updatedAt),
            }
          : normalized;
      }
    }
  } catch {
    return {};
  }
  return next;
}

function writeMap(value: StoredVariantProgress, owner: string | null): void {
  try {
    window.localStorage.setItem(owner ? VARIANT_PROGRESS_KEY + ":" + owner : VARIANT_PROGRESS_KEY, JSON.stringify(value));
  } catch {
    // Best-effort local progress.
  }
}

export function readVariantRatingSparringProgress(
  variant: SupportedVariant,
  bucket: number,
  owner: string | null = null,
): VariantRatingSparringProgress {
  return readMap(owner)[entryKey(variant, bucket)] ?? createEmptyVariantRatingSparringProgress(variant, bucket);
}

export function readAllVariantRatingSparringProgress(
  variant?: SupportedVariant,
  owner: string | null = null,
): VariantRatingSparringProgress[] {
  return Object.values(readMap(owner))
    .filter((entry) => !variant || entry.variant === variant)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function mergeVariantRatingSparringProgressEntries(
  entries: VariantRatingSparringProgress[],
  owner: string | null = null,
): VariantRatingSparringProgress[] {
  const map = readMap(owner);
  for (const entry of entries) {
    const key = entryKey(entry.variant, entry.bucket);
    const current = map[key] ?? createEmptyVariantRatingSparringProgress(entry.variant, entry.bucket);
    map[key] = {
      ...entry,
      attempts: Math.max(current.attempts, Math.max(0, Math.floor(entry.attempts))),
      outplayed: Math.max(current.outplayed, Math.max(0, Math.floor(entry.outplayed))),
      updatedAt: Math.max(current.updatedAt, entry.updatedAt),
    };
  }
  writeMap(map, owner);
  return readAllVariantRatingSparringProgress(undefined, owner);
}

export function recordVariantRatingSparringProgress({
  attemptsDelta,
  bucket,
  outplayedDelta,
  variant,
}: {
  attemptsDelta: number;
  bucket: number;
  outplayedDelta: number;
  variant: SupportedVariant;
}, owner: string | null = null): VariantRatingSparringProgress {
  const map = readMap(owner);
  const current = readVariantRatingSparringProgress(variant, bucket, owner);
  const next = {
    attempts: current.attempts + Math.max(0, Math.floor(attemptsDelta)),
    bucket,
    outplayed: current.outplayed + Math.max(0, Math.floor(outplayedDelta)),
    updatedAt: Date.now(),
    variant,
  };
  map[entryKey(variant, bucket)] = next;
  writeMap(map, owner);
  return next;
}
