import { NextResponse } from "next/server";

import {
  normalizeAtomicRatingSparringBucket,
  normalizeAtomicRatingSparringTrainAs,
  selectAtomicRatingSparringGame,
} from "@/lib/atomic-rating-sparring";
import { isLichessApiError } from "@/lib/server/lichess-api";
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
  } catch (error) {
    if (isLichessApiError(error) && error.status === 429) {
      return NextResponse.json(
        { error: "Lichess is rate limiting requests right now. Try again in a minute." },
        {
          status: 429,
          headers: error.retryAfterSeconds
            ? { "Retry-After": String(error.retryAfterSeconds) }
            : undefined,
        },
      );
    }
    return NextResponse.json(
      { error: "Atomic player pools are not configured yet. Apply the variant pool migration first." },
      { status: 503 },
    );
  }
  if (bucket === null) {
    return NextResponse.json(
      { error: "Choose an Atomic rating band that has a private player pool." },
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
  } catch {
    return NextResponse.json(
      { error: "Could not load an Atomic Rating Sparring game right now." },
      { status: 502 },
    );
  }
}
