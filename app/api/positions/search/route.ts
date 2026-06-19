import { NextResponse } from "next/server";
import type { PositionSearchRequest, PositionSearchResponse } from "@/lib/position-api-types";
import type { PositionFilters } from "@/lib/position-filters";
import { fetchServerPositionsByFilters } from "@/lib/server/position-access";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseRequestBody(value: unknown): PositionSearchRequest | null {
  if (!isRecord(value)) return null;
  const targetCount = Number(value.targetCount);
  const seed = Number(value.seed);
  if (!Number.isFinite(targetCount) || !Number.isFinite(seed)) return null;
  const filters = isRecord(value.filters) ? (value.filters as PositionFilters) : {};
  return { filters, targetCount, seed };
}

export async function POST(request: Request) {
  const parsed = parseRequestBody(await request.json().catch(() => null));
  if (!parsed) {
    return NextResponse.json<PositionSearchResponse>(
      { error: "Invalid position search request." },
      { status: 400 },
    );
  }

  try {
    const positions = await fetchServerPositionsByFilters(parsed);
    return NextResponse.json<PositionSearchResponse>({ positions });
  } catch (error) {
    return NextResponse.json<PositionSearchResponse>(
      { error: error instanceof Error ? error.message : "Could not load positions." },
      { status: 500 },
    );
  }
}
