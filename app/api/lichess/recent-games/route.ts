import { NextResponse } from "next/server";
import {
  buildLichessRecentGamesUrl,
  clampLichessRecentGameLimit,
  getPgnHeaderValue,
  isStandardChessPgn,
  normalizeLichessUsername,
  splitPgnGames,
} from "@/lib/lichess-latest-game";
import { fetchLichessPgn, isLichessApiError } from "@/lib/server/lichess-api";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

type LichessRecentGame = {
  id: string;
  pgn: string;
  event: string | null;
  site: string | null;
  date: string | null;
  white: string;
  black: string;
  whiteRating: number | null;
  blackRating: number | null;
  result: string | null;
  opening: string | null;
  eco: string | null;
  timeControl: string | null;
};

function cleanHeader(value: string | null): string | null {
  const normalized = value?.trim();
  if (!normalized || normalized === "?") return null;
  return normalized;
}

function cleanRating(value: string | null): number | null {
  const normalized = cleanHeader(value);
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return Math.trunc(parsed);
}

function buildGameId(pgn: string, index: number): string {
  const site = cleanHeader(getPgnHeaderValue(pgn, "Site"));
  if (site) {
    const lichessId = site.match(/lichess\.org\/(?:study\/)?([a-zA-Z0-9]{8,12})/)?.[1];
    if (lichessId) return lichessId;
  }
  const date = cleanHeader(getPgnHeaderValue(pgn, "Date")) ?? "unknown-date";
  const white = cleanHeader(getPgnHeaderValue(pgn, "White")) ?? "white";
  const black = cleanHeader(getPgnHeaderValue(pgn, "Black")) ?? "black";
  return `${date}:${white}:${black}:${index}`;
}

function summarizeGame(pgn: string, index: number): LichessRecentGame {
  return {
    id: buildGameId(pgn, index),
    pgn,
    event: cleanHeader(getPgnHeaderValue(pgn, "Event")),
    site: cleanHeader(getPgnHeaderValue(pgn, "Site")),
    date: cleanHeader(getPgnHeaderValue(pgn, "Date")) ?? cleanHeader(getPgnHeaderValue(pgn, "UTCDate")),
    white: cleanHeader(getPgnHeaderValue(pgn, "White")) ?? "White",
    black: cleanHeader(getPgnHeaderValue(pgn, "Black")) ?? "Black",
    whiteRating: cleanRating(getPgnHeaderValue(pgn, "WhiteElo")),
    blackRating: cleanRating(getPgnHeaderValue(pgn, "BlackElo")),
    result: cleanHeader(getPgnHeaderValue(pgn, "Result")),
    opening: cleanHeader(getPgnHeaderValue(pgn, "Opening")),
    eco: cleanHeader(getPgnHeaderValue(pgn, "ECO")),
    timeControl: cleanHeader(getPgnHeaderValue(pgn, "TimeControl")),
  };
}

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 8,
    scope: "lichess-recent-games",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const username = normalizeLichessUsername(searchParams.get("username") ?? "");
  const maxGames = clampLichessRecentGameLimit(Number(searchParams.get("max") ?? 10));
  if (!username) {
    return NextResponse.json(
      { error: "Enter a valid Lichess username." },
      { status: 400 },
    );
  }

  let pgnBatch = "";
  try {
    pgnBatch = await fetchLichessPgn(buildLichessRecentGamesUrl(username, maxGames), {
      cacheSeconds: 60,
      userAgent: "yourline PGN Training",
    });
  } catch (error) {
    if (isLichessApiError(error)) {
      const message =
        error.status === 404
          ? "Could not find that Lichess user."
          : error.status === 429
            ? "Lichess is rate limiting requests right now. Try again in a minute."
            : "Could not import recent Lichess games.";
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
      { error: "Could not import recent Lichess games." },
      { status: 502 },
    );
  }

  const games = splitPgnGames(pgnBatch)
    .filter(isStandardChessPgn)
    .slice(0, maxGames)
    .map(summarizeGame);

  if (games.length === 0) {
    return NextResponse.json(
      { error: "No finished standard PGNs were found for this user." },
      { status: 404 },
    );
  }

  return NextResponse.json(
    { username, games },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
