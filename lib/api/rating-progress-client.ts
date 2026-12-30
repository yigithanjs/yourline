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
  owner?: string,
): Promise<RatingProgressEntry[]> {
  return requireEntries(
    await apiJson<RatingProgressResponse>(pathFor(scope), {
      cache: "no-store",
      fallbackMessage: "Could not load rating progress.",
      timeoutMs: 15000,
      headers: owner ? { "X-Rating-Owner": owner } : undefined,
      signal,
    }),
  );
}

export async function pushRatingProgress(
  scope: RatingProgressScope,
  entries: RatingProgressEntry[],
  signal?: AbortSignal,
  owner?: string,
): Promise<RatingProgressEntry[]> {
  return requireEntries(
    await apiJson<RatingProgressResponse>(pathFor(scope), {
      fallbackMessage: "Could not save rating progress.",
      json: { entries },
      method: "PUT",
      keepalive: true,
      timeoutMs: 15000,
      headers: owner ? { "X-Rating-Owner": owner } : undefined,
      signal,
    }),
  );
}

export async function incrementRatingProgress(
  scope: RatingProgressScope,
  request: RatingProgressIncrementRequest,
  signal?: AbortSignal,
  owner?: string,
): Promise<RatingProgressEntry | null> {
  const payload = await apiJson<RatingProgressIncrementResponse>(pathFor(scope), {
    fallbackMessage: "Could not update rating progress.",
    json: request,
    method: "POST",
    keepalive: true,
    timeoutMs: 15000,
    headers: owner ? { "X-Rating-Owner": owner } : undefined,
    signal,
  });
  if ("error" in payload) throw new Error(payload.error);
  return payload.entry;
}
