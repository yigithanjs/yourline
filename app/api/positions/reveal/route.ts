import { NextResponse } from "next/server";
import type { PositionRevealResponse } from "@/lib/position-api-types";
import { fetchServerPositionRevealContext } from "@/lib/server/position-access";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") ?? "";
  if (!id.trim()) {
    return NextResponse.json<PositionRevealResponse>(
      { error: "Position ID is required." },
      { status: 400 },
    );
  }

  try {
    const position = await fetchServerPositionRevealContext(id);
    return NextResponse.json<PositionRevealResponse>({ position });
  } catch (error) {
    return NextResponse.json<PositionRevealResponse>(
      { error: error instanceof Error ? error.message : "Could not load reveal context." },
      { status: 500 },
    );
  }
}
