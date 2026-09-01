import type { RatingSparringProgressEntry } from "@/lib/rating-sparring-progress";

export const RATING_PROGRESS_SCOPES = ["standard", "atomic", "crazyhouse"] as const;

export type RatingProgressScope = (typeof RATING_PROGRESS_SCOPES)[number];
export type RatingProgressEntry = RatingSparringProgressEntry;

export type RatingProgressSnapshotRequest = {
  entries: RatingProgressEntry[];
};

export type RatingProgressIncrementRequest = {
  attemptsDelta: number;
  bucket: number;
  outplayedDelta: number;
};

export type RatingProgressResponse =
  | { entries: RatingProgressEntry[] }
  | { error: string };

export type RatingProgressIncrementResponse =
  | { entry: RatingProgressEntry | null }
  | { error: string };
