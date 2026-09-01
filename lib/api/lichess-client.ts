import "client-only";

import { apiJson, apiJsonResponse, type ApiJsonResponse } from "@/lib/api/client";
import type {
  DisconnectLichessAccountResponse,
  LichessAccountResponse,
  LichessLinkedAccount,
  LichessRecentGame,
  LichessRecentGamesResponse,
} from "@/lib/api/contracts/lichess";

export function buildLichessConnectHref(nextPath: string): string {
  return `/api/auth/lichess/start?next=${encodeURIComponent(nextPath)}`;
}

export async function loadLinkedLichessAccount(
  signal?: AbortSignal,
): Promise<LichessLinkedAccount | null> {
  const payload = await apiJson<LichessAccountResponse>("/api/auth/lichess/account", {
    cache: "no-store",
    fallbackMessage: "Could not load Lichess account.",
    signal,
  });
  if ("error" in payload) throw new Error(payload.error);
  return payload.account;
}

export async function disconnectLinkedLichessAccount(signal?: AbortSignal): Promise<void> {
  const payload = await apiJson<DisconnectLichessAccountResponse>(
    "/api/auth/lichess/account",
    {
      fallbackMessage: "Could not disconnect Lichess account.",
      method: "DELETE",
      signal,
    },
  );
  if ("error" in payload) throw new Error(payload.error);
}

export async function loadRecentLichessGames(
  username: string,
  maxGames: number,
  signal?: AbortSignal,
): Promise<{ games: LichessRecentGame[]; username: string }> {
  const params = new URLSearchParams({ max: String(maxGames), username });
  const payload = await apiJson<LichessRecentGamesResponse>(
    `/api/lichess/recent-games?${params.toString()}`,
    {
      fallbackMessage: "Could not import recent games.",
      signal,
    },
  );
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}

type RatingSparringPayload = {
  candidates?: unknown;
  error?: unknown;
  metadata?: unknown;
  pgn?: unknown;
  sampledUsername?: unknown;
};

function requestRatingSparringPath(
  path: string,
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<ApiJsonResponse<RatingSparringPayload>> {
  return apiJsonResponse<RatingSparringPayload>(`${path}?${params.toString()}`, { signal });
}

export function requestStandardRatingSparring(
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<ApiJsonResponse<RatingSparringPayload>> {
  return requestRatingSparringPath("/api/lichess/rating-sparring", params, signal);
}

export function requestAtomicRatingSparring(
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<ApiJsonResponse<RatingSparringPayload>> {
  return requestRatingSparringPath("/api/lichess/rating-sparring/atomic", params, signal);
}

export function requestCrazyhouseRatingSparring(
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<ApiJsonResponse<RatingSparringPayload>> {
  return requestRatingSparringPath("/api/lichess/rating-sparring/crazyhouse", params, signal);
}
