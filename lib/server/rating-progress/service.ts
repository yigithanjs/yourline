import "server-only";

import type {
  RatingProgressEntry,
  RatingProgressIncrementRequest,
  RatingProgressScope,
} from "@/lib/api/contracts/rating-progress";
import { RATING_SPARRING_BUCKETS } from "@/lib/rating-sparring-progress";
import type {
  RatingProgressRepository,
  RatingProgressRow,
} from "@/lib/server/rating-progress/repository";

function normalizeRow(row: RatingProgressRow): RatingProgressEntry | null {
  const bucket = Number(row.bucket);
  if (!RATING_SPARRING_BUCKETS.includes(bucket)) return null;
  const attempts = Math.max(0, Math.floor(Number(row.attempts)));
  const updatedAt = Date.parse(row.updated_at);
  return {
    attempts,
    bucket,
    outplayed: Math.min(attempts, Math.max(0, Math.floor(Number(row.outplayed)))),
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
  };
}

export async function loadRatingProgress(
  repository: RatingProgressRepository,
  userId: string,
  scope: RatingProgressScope,
): Promise<RatingProgressEntry[]> {
  return (await repository.load(userId, scope))
    .map(normalizeRow)
    .filter((entry): entry is RatingProgressEntry => entry !== null);
}

export async function saveRatingProgress(
  repository: RatingProgressRepository,
  userId: string,
  scope: RatingProgressScope,
  entries: RatingProgressEntry[],
): Promise<RatingProgressEntry[]> {
  await repository.upsert(
    userId,
    scope,
    entries
      .filter((entry) => RATING_SPARRING_BUCKETS.includes(entry.bucket))
      .filter((entry) => entry.outplayed > 0 || entry.attempts > 0)
      .map((entry) => ({
        attempts: Math.max(0, Math.floor(entry.attempts)),
        bucket: entry.bucket,
        outplayed: Math.min(
          Math.max(0, Math.floor(entry.outplayed)),
          Math.max(0, Math.floor(entry.attempts)),
        ),
      })),
  );
  return loadRatingProgress(repository, userId, scope);
}

export async function incrementRatingProgress(
  repository: RatingProgressRepository,
  userId: string,
  scope: RatingProgressScope,
  input: RatingProgressIncrementRequest,
): Promise<RatingProgressEntry | null> {
  const row = await repository.increment(userId, scope, {
    attemptsDelta: Math.max(0, Math.floor(input.attemptsDelta)),
    bucket: input.bucket,
    outplayedDelta: Math.max(0, Math.floor(input.outplayedDelta)),
  });
  return row ? normalizeRow(row) : null;
}
