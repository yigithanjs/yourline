import { NextResponse } from "next/server";
import {
  buildGuessTheMoveCandidateGames,
  filterFacingChampionGuessTheMoveGames,
} from "@/lib/guess-the-move";
import { fetchServerPositionsByFilters } from "@/lib/server/position-access";
import { findTrainingPathLesson } from "@/lib/training-path-lessons";
import { getRequestLogMetadata, logServerError } from "@/lib/server/logging";
import { enforceRequestRateLimit } from "@/lib/server/request-security";
import type { GuessTheMoveLessonResponse } from "@/lib/api/contracts/guess-the-move";

const GTM_LESSON_TARGET_COUNT = 48;
const GTM_LESSON_GAME_LIMIT = 24;

function parseSeed(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return Date.now();
  return Math.max(1, Math.trunc(parsed));
}

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 20,
    scope: "guess-the-move-lesson",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(request.url);
  const lessonId = url.searchParams.get("lessonId")?.trim() ?? "";
  if (lessonId.length > 100) {
    return NextResponse.json<GuessTheMoveLessonResponse>(
      { error: "Unknown lesson." },
      { status: 404 },
    );
  }
  const resolved = findTrainingPathLesson(lessonId);

  if (!resolved) {
    return NextResponse.json<GuessTheMoveLessonResponse>(
      { error: "Unknown lesson." },
      { status: 404 },
    );
  }

  try {
    const positions = await fetchServerPositionsByFilters({
      filters: resolved.lesson.filters,
      targetCount: GTM_LESSON_TARGET_COUNT,
      seed: parseSeed(url.searchParams.get("seed")),
    }, { includeFullGamePgn: true });
    const candidateGames = buildGuessTheMoveCandidateGames(positions);
    const games =
      resolved.unit.id === "facing-the-champion"
        ? filterFacingChampionGuessTheMoveGames(
            candidateGames,
            resolved.lesson.filters.opponentNameContains,
          ).slice(0, GTM_LESSON_GAME_LIMIT)
        : candidateGames.slice(0, GTM_LESSON_GAME_LIMIT);

    return NextResponse.json<GuessTheMoveLessonResponse>(
      {
        lesson: {
          id: resolved.lesson.id,
          title: resolved.lesson.title,
          unitId: resolved.unit.id,
          unitTitle: resolved.unit.title,
        },
        games,
      },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  } catch (error) {
    logServerError("guess_the_move.lesson", error, {
      ...getRequestLogMetadata(request),
      lessonId,
    });
    return NextResponse.json<GuessTheMoveLessonResponse>(
      { error: "Could not load Guess The Move games right now." },
      { status: 500 },
    );
  }
}
