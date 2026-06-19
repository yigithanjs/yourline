import { NextResponse } from "next/server";
import {
  buildLichessLatestGameUrl,
  isStandardChessPgn,
  looksLikePgn,
  normalizeLichessUsername,
} from "@/lib/lichess-latest-game";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const username = normalizeLichessUsername(searchParams.get("username") ?? "");
  if (!username) {
    return NextResponse.json(
      { error: "Enter a valid Lichess username." },
      { status: 400 },
    );
  }

  const response = await fetch(buildLichessLatestGameUrl(username), {
    headers: {
      Accept: "application/x-chess-pgn",
      "User-Agent": "yourline PGN Training",
    },
    next: { revalidate: 0 },
  });

  if (response.status === 404) {
    return NextResponse.json(
      { error: "Could not find that Lichess user." },
      { status: 404 },
    );
  }

  if (response.status === 429) {
    return NextResponse.json(
      { error: "Lichess is rate limiting requests right now. Try again in a bit." },
      { status: 429 },
    );
  }

  if (!response.ok) {
    return NextResponse.json(
      { error: "Could not import the latest Lichess game." },
      { status: 502 },
    );
  }

  const pgn = (await response.text()).trim();
  if (!looksLikePgn(pgn) || !isStandardChessPgn(pgn)) {
    return NextResponse.json(
      { error: "No finished standard PGN was found for this user." },
      { status: 404 },
    );
  }

  return NextResponse.json({ username, pgn });
}
