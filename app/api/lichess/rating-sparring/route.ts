import { NextResponse } from "next/server";
import {
  normalizeRatingSparringBucket,
  normalizeRatingSparringSpeeds,
  normalizeRatingSparringTrainAs,
  selectRatingSparringPlayerGames,
} from "@/lib/lichess-rating-sparring";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const bucket = await normalizeRatingSparringBucket(searchParams.get("bucket"));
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
  } catch {
    return NextResponse.json(
      { error: "Could not load a rating sparring game right now." },
      { status: 502 },
    );
  }
}
