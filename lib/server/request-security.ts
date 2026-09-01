import "server-only";

import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse } from "next/server";

type RateLimitBucket = {
  count: number;
  policyFingerprint: string;
  resetAt: number;
};

type RateLimitStore = {
  buckets: Map<string, RateLimitBucket>;
  lastCleanupAt: number;
};

type RateLimitGlobal = typeof globalThis & {
  __yourlineRateLimitStore?: RateLimitStore;
};

export type RequestRateLimitPolicy = {
  identifier?: string;
  limit: number;
  scope: string;
  windowMs: number;
};

export type RequestRateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

export type JsonBodyResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status: 400 | 413 | 415 };

const DEFAULT_JSON_BODY_LIMIT_BYTES = 16 * 1024;
const RATE_LIMIT_STORE_MAX_BUCKETS = 10_000;
const RATE_LIMIT_CLEANUP_INTERVAL_MS = 60_000;

function getRateLimitStore(): RateLimitStore {
  const globalObject = globalThis as RateLimitGlobal;
  globalObject.__yourlineRateLimitStore ??= {
    buckets: new Map(),
    lastCleanupAt: 0,
  };
  return globalObject.__yourlineRateLimitStore;
}

function cleanupExpiredBuckets(store: RateLimitStore, now: number): void {
  if (
    now - store.lastCleanupAt < RATE_LIMIT_CLEANUP_INTERVAL_MS &&
    store.buckets.size < RATE_LIMIT_STORE_MAX_BUCKETS
  ) {
    return;
  }

  for (const [key, bucket] of store.buckets) {
    if (bucket.resetAt <= now) store.buckets.delete(key);
  }
  store.lastCleanupAt = now;

  if (store.buckets.size <= RATE_LIMIT_STORE_MAX_BUCKETS) return;
  for (const key of store.buckets.keys()) {
    store.buckets.delete(key);
    if (store.buckets.size <= RATE_LIMIT_STORE_MAX_BUCKETS) break;
  }
}

function normalizeClientAddress(value: string | null): string | null {
  const candidate = value?.split(",")[0]?.trim();
  if (!candidate) return null;
  return isIP(candidate) ? candidate : null;
}

function hashRateLimitIdentifier(value: string): string {
  return createHash("sha256").update(value).digest("base64url").slice(0, 22);
}

export function resolveRequestClientAddress(request: Request): string {
  return (
    normalizeClientAddress(request.headers.get("x-vercel-forwarded-for")) ??
    normalizeClientAddress(request.headers.get("cf-connecting-ip")) ??
    normalizeClientAddress(request.headers.get("x-forwarded-for")) ??
    normalizeClientAddress(request.headers.get("x-real-ip")) ??
    "unknown"
  );
}

export function checkRequestRateLimit(
  request: Request,
  policy: RequestRateLimitPolicy,
  now = Date.now(),
): RequestRateLimitResult {
  const limit = Math.max(1, Math.trunc(policy.limit));
  const windowMs = Math.max(1_000, Math.trunc(policy.windowMs));
  const store = getRateLimitStore();
  cleanupExpiredBuckets(store, now);

  const identifier = policy.identifier?.trim() || resolveRequestClientAddress(request);
  const key = `${policy.scope}:${hashRateLimitIdentifier(identifier.slice(0, 256))}`;
  const policyFingerprint = `${limit}:${windowMs}`;
  const current = store.buckets.get(key);
  const bucket =
    !current || current.resetAt <= now || current.policyFingerprint !== policyFingerprint
      ? { count: 0, policyFingerprint, resetAt: now + windowMs }
      : current;

  bucket.count += 1;
  store.buckets.set(key, bucket);

  const allowed = bucket.count <= limit;
  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - bucket.count),
    resetAt: bucket.resetAt,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1_000)),
  };
}

export function rateLimitHeaders(result: RequestRateLimitResult): HeadersInit {
  return {
    "RateLimit-Limit": String(result.limit),
    "RateLimit-Remaining": String(result.remaining),
    "RateLimit-Reset": String(Math.ceil(result.resetAt / 1_000)),
  };
}

export function enforceRequestRateLimit(
  request: Request,
  policy: RequestRateLimitPolicy,
): NextResponse | null {
  const result = checkRequestRateLimit(request, policy);
  if (result.allowed) return null;

  return NextResponse.json(
    { error: "Too many requests. Please wait and try again." },
    {
      status: 429,
      headers: {
        ...rateLimitHeaders(result),
        "Retry-After": String(result.retryAfterSeconds),
        "Cache-Control": "no-store",
      },
    },
  );
}

export function isSameOriginMutation(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin") return false;
  const provenance = origin ?? request.headers.get("referer");
  if (!provenance) return fetchSite === "same-origin";

  try {
    const requestUrl = new URL(request.url);
    const expectedOrigins = new Set([requestUrl.origin]);
    const host = request.headers.get("host")?.trim();
    if (host) {
      const forwardedProtocol = request.headers
        .get("x-forwarded-proto")
        ?.split(",")[0]
        ?.trim();
      const protocol = forwardedProtocol === "http" || forwardedProtocol === "https"
        ? `${forwardedProtocol}:`
        : requestUrl.protocol;
      expectedOrigins.add(new URL(`${protocol}//${host}`).origin);
    }
    return expectedOrigins.has(new URL(provenance).origin);
  } catch {
    return false;
  }
}

export async function readJsonBody<T>(
  request: Request,
  maxBytes = DEFAULT_JSON_BODY_LIMIT_BYTES,
): Promise<JsonBodyResult<T>> {
  const contentType = request.headers.get("content-type");
  const mediaType = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return { ok: false, error: "Expected a JSON request body.", status: 415 };
  }

  const safeMaxBytes = Math.max(1, Math.trunc(maxBytes));
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > safeMaxBytes) {
    return { ok: false, error: "Request body is too large.", status: 413 };
  }

  if (!request.body) {
    return { ok: false, error: "A JSON request body is required.", status: 400 };
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    totalBytes += value.byteLength;
    if (totalBytes > safeMaxBytes) {
      await reader.cancel();
      return { ok: false, error: "Request body is too large.", status: 413 };
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();

  try {
    return { ok: true, value: JSON.parse(text) as T };
  } catch {
    return { ok: false, error: "Request body must contain valid JSON.", status: 400 };
  }
}

export const __testing__ = {
  getRateLimitStore,
};
