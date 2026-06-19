import { NextResponse } from "next/server";
import type { PositionsByIdsRequest, PositionsByIdsResponse } from "@/lib/position-api-types";
import { fetchServerPositionsByOrderedIds } from "@/lib/server/position-access";

export const runtime = "nodejs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseRequestBody(value: unknown): PositionsByIdsRequest | null {
  if (!isRecord(value) || !Array.isArray(value.ids)) return null;
  const ids = value.ids.filter((id): id is string => typeof id === "string");
  return { ids };
}

export async function POST(request: Request) {
  const parsed = parseRequestBody(await request.json().catch(() => null));
  if (!parsed) {
    return NextResponse.json<PositionsByIdsResponse>(
      { error: "Invalid position ID request." },
      { status: 400 },
    );
  }

  try {
    const positions = await fetchServerPositionsByOrderedIds(parsed.ids);
    return NextResponse.json<PositionsByIdsResponse>({ positions });
  } catch (error) {
    return NextResponse.json<PositionsByIdsResponse>(
      { error: error instanceof Error ? error.message : "Could not load positions." },
      { status: 500 },
    );
  }
}
