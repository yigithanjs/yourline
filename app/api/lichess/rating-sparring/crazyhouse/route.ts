import { NextResponse } from "next/server";

import {
  normalizeCrazyhouseRatingSparringBucket,
  normalizeCrazyhouseRatingSparringTrainAs,
  selectCrazyhouseRatingSparringGame,
} from "@/lib/crazyhouse-rating-sparring";
import { sparringErrorResponse } from "@/lib/server/sparring-error";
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
  } catch (error) {
    return sparringErrorResponse(error);
  }
}
