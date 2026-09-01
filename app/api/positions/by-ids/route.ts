import { NextResponse } from "next/server";
import type { PositionsByIdsRequest, PositionsByIdsResponse } from "@/lib/position-api-types";
import { fetchServerPositionsByOrderedIds } from "@/lib/server/position-access";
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

function parseRequestBody(value: unknown): PositionsByIdsRequest | null {
  if (!isRecord(value) || !Array.isArray(value.ids)) return null;
  if (value.ids.length > 100) return null;
  const ids: string[] = [];
  for (const id of value.ids) {
    if (typeof id !== "string" || id.length > 64) return null;
    ids.push(id);
  }
  return { ids: [...new Set(ids)] };
}

export async function POST(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 60,
    scope: "positions-by-ids",
    windowMs: 60_000,
  });
  if (limited) return limited;
  if (!isSameOriginMutation(request)) {
    return NextResponse.json<PositionsByIdsResponse>(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  }

  const body = await readJsonBody<unknown>(request);
  if (!body.ok) {
    return NextResponse.json<PositionsByIdsResponse>(
      { error: body.error },
      { status: body.status },
    );
  }

  const parsed = parseRequestBody(body.value);
  if (!parsed) {
    return NextResponse.json<PositionsByIdsResponse>(
      { error: "Invalid position ID request." },
      { status: 400 },
    );
  }

  try {
    const positions = await fetchServerPositionsByOrderedIds(parsed.ids);
    return NextResponse.json<PositionsByIdsResponse>(
      { positions },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("positions.by_ids", error, getRequestLogMetadata(request));
    return NextResponse.json<PositionsByIdsResponse>(
      { error: "Could not load positions." },
      { status: 500 },
    );
  }
}
