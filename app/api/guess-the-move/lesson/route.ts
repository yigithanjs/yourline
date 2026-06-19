import { NextResponse } from "next/server";
import {
  buildGuessTheMoveCandidateGames,
  filterFacingChampionGuessTheMoveGames,
} from "@/lib/guess-the-move";
import { fetchServerPositionsByFilters } from "@/lib/server/position-access";
import { findTrainingPathLesson } from "@/lib/training-path-lessons";

const GTM_LESSON_TARGET_COUNT = 48;
const GTM_LESSON_GAME_LIMIT = 24;

function parseSeed(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return Date.now();
  return Math.max(1, Math.trunc(parsed));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const lessonId = url.searchParams.get("lessonId")?.trim() ?? "";
  const resolved = findTrainingPathLesson(lessonId);

  if (!resolved) {
    return NextResponse.json({ error: "Unknown lesson." }, { status: 404 });
  }

  try {
    const positions = await fetchServerPositionsByFilters({
      filters: resolved.lesson.filters,
      targetCount: GTM_LESSON_TARGET_COUNT,
      seed: parseSeed(url.searchParams.get("seed")),
    });
    const candidateGames = buildGuessTheMoveCandidateGames(positions);
    const games =
      resolved.unit.id === "facing-the-champion"
        ? filterFacingChampionGuessTheMoveGames(
            candidateGames,
            resolved.lesson.filters.opponentNameContains,
          ).slice(0, GTM_LESSON_GAME_LIMIT)
        : candidateGames.slice(0, GTM_LESSON_GAME_LIMIT);

    return NextResponse.json({
      lesson: {
        id: resolved.lesson.id,
        title: resolved.lesson.title,
        unitId: resolved.unit.id,
        unitTitle: resolved.unit.title,
      },
      games,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load Guess The Move games right now." },
      { status: 500 },
    );
  }
}
