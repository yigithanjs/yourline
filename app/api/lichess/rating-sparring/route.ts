import { NextResponse } from "next/server";
import {
  normalizeRatingSparringBucket,
  normalizeRatingSparringSpeeds,
  normalizeRatingSparringTrainAs,
  selectRatingSparringPlayerGames,
} from "@/lib/lichess-rating-sparring";
import { sparringErrorResponse } from "@/lib/server/sparring-error";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 12,
    scope: "lichess-rating-sparring-standard",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  let bucket: number | null;
  try {
    bucket = await normalizeRatingSparringBucket(searchParams.get("bucket"));
  } catch {
    return NextResponse.json(
      { error: "Player search is temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }
  if (bucket === null) {
    return NextResponse.json(
      { error: "Choose a supported rating band." },
      { status: 400 },
    );
  }

  const speeds = normalizeRatingSparringSpeeds(searchParams.get("speeds"));
  const trainAs = normalizeRatingSparringTrainAs(searchParams.get("trainAs"));
  const excludedUsernames = (searchParams.get("exclude") ?? "")
    .split(",")
    .map((username) => username.trim())
    .filter(Boolean)
    .slice(0, 50);

  try {
    const playerGames = await selectRatingSparringPlayerGames({
      bucket,
      speeds,
      trainAs,
      excludedUsernames,
    });
    if (!playerGames) {
      return NextResponse.json(
        { error: "No suitable recent game found for this band. Try another rating or speed." },
        { status: 404 },
      );
    }

    return NextResponse.json(playerGames);
  } catch (error) {
    return sparringErrorResponse(error);
  }
}
