import { NextResponse } from "next/server";

import {
  normalizeAtomicRatingSparringBucket,
  normalizeAtomicRatingSparringTrainAs,
  selectAtomicRatingSparringGame,
} from "@/lib/atomic-rating-sparring";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  let bucket: number | null = null;
  try {
    bucket = await normalizeAtomicRatingSparringBucket(searchParams.get("bucket"));
  } catch {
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
