import "client-only";

import { apiJson } from "@/lib/api/client";
import type {
  RatingProgressEntry,
  RatingProgressIncrementRequest,
  RatingProgressIncrementResponse,
  RatingProgressResponse,
  RatingProgressScope,
} from "@/lib/api/contracts/rating-progress";

function pathFor(scope: RatingProgressScope): string {
  return `/api/rating-progress/${scope}`;
}

function requireEntries(payload: RatingProgressResponse): RatingProgressEntry[] {
  if ("error" in payload) throw new Error(payload.error);
  return payload.entries;
}

export async function fetchRatingProgress(
  scope: RatingProgressScope,
  signal?: AbortSignal,
): Promise<RatingProgressEntry[]> {
  return requireEntries(
    await apiJson<RatingProgressResponse>(pathFor(scope), {
      cache: "no-store",
      fallbackMessage: "Could not load rating progress.",
      signal,
    }),
  );
}

export async function pushRatingProgress(
  scope: RatingProgressScope,
  entries: RatingProgressEntry[],
  signal?: AbortSignal,
): Promise<RatingProgressEntry[]> {
  return requireEntries(
    await apiJson<RatingProgressResponse>(pathFor(scope), {
      fallbackMessage: "Could not save rating progress.",
      json: { entries },
      method: "PUT",
      signal,
    }),
  );
}

export async function incrementRatingProgress(
  scope: RatingProgressScope,
  request: RatingProgressIncrementRequest,
  signal?: AbortSignal,
): Promise<RatingProgressEntry | null> {
  const payload = await apiJson<RatingProgressIncrementResponse>(pathFor(scope), {
    fallbackMessage: "Could not update rating progress.",
    json: request,
    method: "POST",
    signal,
  });
  if ("error" in payload) throw new Error(payload.error);
  return payload.entry;
}
