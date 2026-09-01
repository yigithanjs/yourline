import { NextResponse } from "next/server";
import type { PositionSearchRequest, PositionSearchResponse } from "@/lib/position-api-types";
import { parsePositionFilters } from "@/lib/position-filters";
import { fetchServerPositionsByFilters } from "@/lib/server/position-access";
import { getRequestLogMetadata, logServerError } from "@/lib/server/logging";
import {
  enforceRequestRateLimit,
  isSameOriginMutation,
  readJsonBody,
} from "@/lib/server/request-security";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseRequestBody(value: unknown): PositionSearchRequest | null {
  if (!isRecord(value)) return null;
  const { targetCount, seed } = value;
  if (
    typeof targetCount !== "number" ||
    !Number.isInteger(targetCount) ||
    targetCount < 1 ||
    targetCount > 50 ||
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed)
  ) {
    return null;
  }
  const filters = value.filters === undefined ? {} : parsePositionFilters(value.filters);
  if (!filters) return null;
  return { filters, targetCount, seed };
}

export async function POST(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 40,
    scope: "positions-search",
    windowMs: 60_000,
  });
  if (limited) return limited;
  if (!isSameOriginMutation(request)) {
    return NextResponse.json<PositionSearchResponse>(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  }

  const body = await readJsonBody<unknown>(request);
  if (!body.ok) {
    return NextResponse.json<PositionSearchResponse>(
      { error: body.error },
      { status: body.status },
    );
  }

  const parsed = parseRequestBody(body.value);
  if (!parsed) {
    return NextResponse.json<PositionSearchResponse>(
      { error: "Invalid position search request." },
      { status: 400 },
    );
  }

  try {
    const positions = await fetchServerPositionsByFilters(parsed);
    return NextResponse.json<PositionSearchResponse>(
      { positions },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("positions.search", error, getRequestLogMetadata(request));
    return NextResponse.json<PositionSearchResponse>(
      { error: "Could not load positions." },
      { status: 500 },
    );
  }
}
