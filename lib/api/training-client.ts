import "client-only";

import { apiJson } from "@/lib/api/client";
import type { GuessTheMoveLessonResponse } from "@/lib/api/contracts/guess-the-move";

export async function loadGuessTheMoveLesson(
  lessonId: string,
  seed: number,
  signal?: AbortSignal,
): Promise<Exclude<GuessTheMoveLessonResponse, { error: string }>> {
  const params = new URLSearchParams({ lessonId, seed: String(seed) });
  const payload = await apiJson<GuessTheMoveLessonResponse>(
    `/api/guess-the-move/lesson?${params.toString()}`,
    {
      fallbackMessage: "Could not load a game.",
      signal,
    },
  );
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}
