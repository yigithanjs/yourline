import "client-only";

import { ApiClientError, apiJson } from "@/lib/api/client";
import type {
  PositionRevealContextRow,
  PositionRevealResponse,
  PositionSearchRequest,
  PositionSearchResponse,
  PositionsByIdsResponse,
} from "@/lib/position-api-types";
import type { PositionRow } from "@/lib/position-row";

export { ApiClientError };

export async function searchPositions(
  request: PositionSearchRequest,
  signal?: AbortSignal,
): Promise<PositionRow[]> {
  const payload = await apiJson<PositionSearchResponse>("/api/positions/search", {
    fallbackMessage: "Could not load positions.",
    json: request,
    method: "POST",
    timeoutMs: 15000,
    signal,
  });
  if ("error" in payload) throw new Error(payload.error);
  return payload.positions;
}

export async function loadPositionsByIds(
  ids: string[],
  signal?: AbortSignal,
): Promise<PositionRow[]> {
  const payload = await apiJson<PositionsByIdsResponse>("/api/positions/by-ids", {
    fallbackMessage: "Could not load review positions.",
    json: { ids },
    method: "POST",
    timeoutMs: 15000,
    signal,
  });
  if ("error" in payload) throw new Error(payload.error);
  return payload.positions;
}

export async function loadPositionReveal(
  id: string,
  signal?: AbortSignal,
): Promise<PositionRevealContextRow | null> {
  const path = `/api/positions/reveal?id=${encodeURIComponent(id)}`;
  const payload = await apiJson<PositionRevealResponse>(path, {
    fallbackMessage: "Could not load position reveal context.",
    timeoutMs: 15000,
    signal,
  });
  if ("error" in payload) throw new Error(payload.error);
  return payload.position;
}
