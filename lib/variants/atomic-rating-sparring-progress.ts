"use client";

import {
  createEmptyVariantRatingSparringProgress,
  mergeVariantRatingSparringProgressEntries,
  readAllVariantRatingSparringProgress,
  readVariantRatingSparringProgress,
  recordVariantRatingSparringProgress,
  type VariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";

export type AtomicRatingSparringProgress = Omit<VariantRatingSparringProgress, "variant">;

function withoutVariant(entry: VariantRatingSparringProgress): AtomicRatingSparringProgress {
  return {
    attempts: entry.attempts,
    bucket: entry.bucket,
    outplayed: entry.outplayed,
    updatedAt: entry.updatedAt,
  };
}

export function createEmptyAtomicRatingSparringProgress(bucket: number): AtomicRatingSparringProgress {
  return withoutVariant(createEmptyVariantRatingSparringProgress("atomic", bucket));
}

export function readAtomicRatingSparringProgress(bucket: number, owner: string | null = null): AtomicRatingSparringProgress {
  return withoutVariant(readVariantRatingSparringProgress("atomic", bucket, owner));
}

export function readAllAtomicRatingSparringProgress(): AtomicRatingSparringProgress[] {
  return readAllVariantRatingSparringProgress("atomic").map(withoutVariant);
}

export function mergeAtomicRatingSparringProgressEntries(
  entries: AtomicRatingSparringProgress[],
): AtomicRatingSparringProgress[] {
  mergeVariantRatingSparringProgressEntries(entries.map((entry) => ({ ...entry, variant: "atomic" })));
  return readAllAtomicRatingSparringProgress();
}

export function recordAtomicRatingSparringProgress(params: {
  attemptsDelta: number;
  bucket: number;
  outplayedDelta: number;
}): AtomicRatingSparringProgress {
  return withoutVariant(recordVariantRatingSparringProgress({ ...params, variant: "atomic" }));
}
