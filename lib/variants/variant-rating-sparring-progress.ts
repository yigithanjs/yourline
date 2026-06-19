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

function readMap(): StoredVariantProgress {
  if (typeof window === "undefined") return {};
  const next: StoredVariantProgress = {};
  try {
    const value = JSON.parse(window.localStorage.getItem(VARIANT_PROGRESS_KEY) ?? "{}") as unknown;
    if (value && typeof value === "object") {
      for (const entry of Object.values(value as Record<string, unknown>)) {
        const normalized = normalizeEntry(entry);
        if (normalized) next[entryKey(normalized.variant, normalized.bucket)] = normalized;
      }
    }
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

function writeMap(value: StoredVariantProgress): void {
  try {
    window.localStorage.setItem(VARIANT_PROGRESS_KEY, JSON.stringify(value));
  } catch {
    // Best-effort local progress.
  }
}

export function readVariantRatingSparringProgress(
  variant: SupportedVariant,
  bucket: number,
): VariantRatingSparringProgress {
  return readMap()[entryKey(variant, bucket)] ?? createEmptyVariantRatingSparringProgress(variant, bucket);
}

export function readAllVariantRatingSparringProgress(
  variant?: SupportedVariant,
): VariantRatingSparringProgress[] {
  return Object.values(readMap())
    .filter((entry) => !variant || entry.variant === variant)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function mergeVariantRatingSparringProgressEntries(
  entries: VariantRatingSparringProgress[],
): VariantRatingSparringProgress[] {
  const map = readMap();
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
  writeMap(map);
  return readAllVariantRatingSparringProgress();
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
}): VariantRatingSparringProgress {
  const map = readMap();
  const current = readVariantRatingSparringProgress(variant, bucket);
  const next = {
    attempts: current.attempts + Math.max(0, Math.floor(attemptsDelta)),
    bucket,
    outplayed: current.outplayed + Math.max(0, Math.floor(outplayedDelta)),
    updatedAt: Date.now(),
    variant,
  };
  map[entryKey(variant, bucket)] = next;
  writeMap(map);
  return next;
}
