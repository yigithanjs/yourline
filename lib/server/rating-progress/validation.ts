import "server-only";

import {
  RATING_PROGRESS_SCOPES,
  type RatingProgressEntry,
  type RatingProgressIncrementRequest,
  type RatingProgressScope,
} from "@/lib/api/contracts/rating-progress";
import { RATING_SPARRING_BUCKETS } from "@/lib/rating-sparring-progress";

const MAX_COUNTER = 1_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isCounter(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_COUNTER;
}

function isBucket(value: unknown): value is number {
  return typeof value === "number" && RATING_SPARRING_BUCKETS.includes(value);
}

export function parseRatingProgressScope(value: string): RatingProgressScope | null {
  return (RATING_PROGRESS_SCOPES as readonly string[]).includes(value)
    ? (value as RatingProgressScope)
    : null;
}

export function parseRatingProgressEntries(value: unknown): RatingProgressEntry[] | null {
  if (!isRecord(value) || !Array.isArray(value.entries) || value.entries.length > RATING_SPARRING_BUCKETS.length) {
    return null;
  }
  const seen = new Set<number>();
  const entries: RatingProgressEntry[] = [];
  for (const entry of value.entries) {
    if (!isRecord(entry) || !isBucket(entry.bucket) || seen.has(entry.bucket)) return null;
    if (!isCounter(entry.attempts) || !isCounter(entry.outplayed) || entry.outplayed > entry.attempts) return null;
    if (typeof entry.updatedAt !== "number" || !Number.isFinite(entry.updatedAt) || entry.updatedAt < 0) return null;
    seen.add(entry.bucket);
    entries.push({
      attempts: entry.attempts,
      bucket: entry.bucket,
      outplayed: entry.outplayed,
      updatedAt: entry.updatedAt,
    });
  }
  return entries;
}

export function parseRatingProgressIncrement(value: unknown): RatingProgressIncrementRequest | null {
  if (!isRecord(value) || !isBucket(value.bucket)) return null;
  if (!isCounter(value.attemptsDelta) || !isCounter(value.outplayedDelta)) return null;
  if (value.outplayedDelta > value.attemptsDelta) return null;
  return {
    attemptsDelta: value.attemptsDelta,
    bucket: value.bucket,
    outplayedDelta: value.outplayedDelta,
  };
}
