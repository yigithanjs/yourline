import { NextResponse } from "next/server";

import {
  normalizeAtomicRatingSparringBucket,
  normalizeAtomicRatingSparringTrainAs,
  selectAtomicRatingSparringGame,
} from "@/lib/atomic-rating-sparring";
import { sparringErrorResponse } from "@/lib/server/sparring-error";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 12,
    scope: "lichess-rating-sparring-atomic",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  let bucket: number | null = null;
  try {
    bucket = await normalizeAtomicRatingSparringBucket(searchParams.get("bucket"));
  } catch {
    return NextResponse.json(
      { error: "Player search is temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }
  if (bucket === null) {
    return NextResponse.json(
      { error: "Choose another rating band. No players are available for this one." },
      { status: 400 },
    );
  }

  try {
    const selection = await selectAtomicRatingSparringGame({
      bucket,
      trainAs: normalizeAtomicRatingSparringTrainAs(searchParams.get("trainAs")),
    });
    if (!selection) {
      return NextResponse.json(
        { error: "No suitable recent Atomic game found for this band. Try another rating." },
        { status: 404 },
      );
    }
    return NextResponse.json(selection);
  } catch (error) {
    return sparringErrorResponse(error);
  }
}
