import { NextResponse } from "next/server";
import {
  buildLichessLatestGameUrl,
  isStandardChessPgn,
  looksLikePgn,
  normalizeLichessUsername,
} from "@/lib/lichess-latest-game";
import { fetchLichessPgn, isLichessApiError } from "@/lib/server/lichess-api";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 8,
    scope: "lichess-latest-game",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const username = normalizeLichessUsername(searchParams.get("username") ?? "");
  if (!username) {
    return NextResponse.json(
      { error: "Enter a valid Lichess username." },
      { status: 400 },
    );
  }

  let pgn = "";
  try {
    pgn = (
      await fetchLichessPgn(buildLichessLatestGameUrl(username), {
        cacheSeconds: 60,
        userAgent: "yourline PGN Training",
      })
    ).trim();
  } catch (error) {
    if (isLichessApiError(error)) {
      const message =
        error.status === 404
          ? "Could not find that Lichess user."
          : error.status === 429
            ? "Lichess is rate limiting requests right now. Try again in a minute."
            : "Could not import the latest Lichess game.";
      return NextResponse.json(
        { error: message },
        {
          status: error.status,
          headers: error.retryAfterSeconds
            ? { "Retry-After": String(error.retryAfterSeconds) }
            : undefined,
        },
      );
    }
    return NextResponse.json(
      { error: "Could not import the latest Lichess game." },
      { status: 502 },
    );
  }

  if (!looksLikePgn(pgn) || !isStandardChessPgn(pgn)) {
    return NextResponse.json(
      { error: "No finished standard PGN was found for this user." },
      { status: 404 },
    );
  }

  return NextResponse.json(
    { username, pgn },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
