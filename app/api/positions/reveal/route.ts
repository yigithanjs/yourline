import { NextResponse } from "next/server";
import type { PositionRevealResponse } from "@/lib/position-api-types";
import { fetchServerPositionRevealContext } from "@/lib/server/position-access";
import { getRequestLogMetadata, logServerError } from "@/lib/server/logging";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 90,
    scope: "positions-reveal",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") ?? "";
  if (!id.trim() || id.length > 64) {
    return NextResponse.json<PositionRevealResponse>(
      { error: "Position ID is required." },
      { status: 400 },
    );
  }

  try {
    const position = await fetchServerPositionRevealContext(id);
    return NextResponse.json<PositionRevealResponse>(
      { position },
      {
        headers: {
          "Cache-Control": "private, max-age=300",
        },
      },
    );
  } catch (error) {
    logServerError("positions.reveal", error, {
      ...getRequestLogMetadata(request),
      positionId: id.slice(0, 64),
    });
    return NextResponse.json<PositionRevealResponse>(
      { error: "Could not load reveal context." },
      { status: 500 },
    );
  }
}
