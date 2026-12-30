import "client-only";

import { apiJson, apiJsonResponse, readRetryAfterSeconds, type ApiJsonResponse } from "@/lib/api/client";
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
    timeoutMs: 10000,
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
      timeoutMs: 25000,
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

const cooldownKey = "yourline.sparring.retryAt";

function checkCooldown() {
  let until = 0;
  try { until = Number(sessionStorage.getItem(cooldownKey)); } catch {}
  const left = Math.ceil((until - Date.now()) / 1000);
  if (Number.isFinite(left) && left > 0)
    throw new Error(`Lichess is busy. Try again in ${left} second${left === 1 ? "" : "s"}.`);
}

async function requestRatingSparringPath(
  path: string,
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<ApiJsonResponse<RatingSparringPayload>> {
  checkCooldown();
  const result = await apiJsonResponse<RatingSparringPayload>(
    `${path}?${params.toString()}`, { signal, timeoutMs: 30000 },
  ).catch(error => {
    if (!signal?.aborted && error?.name === "TimeoutError")
      throw new Error("The game search timed out. Please try again.");
    throw error;
  });
  if (result.response.status === 429) {
    const seconds = readRetryAfterSeconds(result.response);
    if (seconds) {
      try { sessionStorage.setItem(cooldownKey, String(Date.now() + seconds * 1000)); } catch {}
    }
  }
  // Only an exhausted player sample warrants trying another one.
  if ((!result.response.ok && result.response.status !== 404) || !result.payload) {
    throw new Error(
      typeof result.payload?.error === "string"
        ? result.payload.error
        : "Could not load a sparring game. Please try again later.",
    );
  }
  return result;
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
