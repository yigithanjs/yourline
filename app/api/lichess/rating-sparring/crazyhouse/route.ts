import { NextResponse } from "next/server";

import {
  normalizeCrazyhouseRatingSparringBucket,
  normalizeCrazyhouseRatingSparringTrainAs,
  selectCrazyhouseRatingSparringGame,
} from "@/lib/crazyhouse-rating-sparring";
import { isLichessApiError } from "@/lib/server/lichess-api";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 12,
    scope: "lichess-rating-sparring-crazyhouse",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  let bucket: number | null = null;
  try {
    bucket = await normalizeCrazyhouseRatingSparringBucket(searchParams.get("bucket"));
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
      { error: "Crazyhouse player pools are not configured yet. Apply the variant pool migration first." },
      { status: 503 },
    );
  }
  if (bucket === null) {
    return NextResponse.json(
      { error: "Choose a Crazyhouse rating band that has a private player pool." },
      { status: 400 },
    );
  }

  try {
    const selection = await selectCrazyhouseRatingSparringGame({
      bucket,
      trainAs: normalizeCrazyhouseRatingSparringTrainAs(searchParams.get("trainAs")),
    });
    if (!selection) {
      return NextResponse.json(
        { error: "No suitable recent Crazyhouse game found for this band. Try another rating." },
        { status: 404 },
      );
    }
    return NextResponse.json(selection);
  } catch {
    return NextResponse.json(
      { error: "Could not load a Crazyhouse Rating Sparring game right now." },
      { status: 502 },
    );
  }
}
