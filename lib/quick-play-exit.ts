export const LESSON_EXIT_CONFIRMATION_MESSAGE =
  "Leaving this lesson will reset your current attempt and start a new set next time. Continue?";

export function isFinalRevealExit(params: {
  phase: "play" | "summary" | "reveal" | "done";
  index: number;
  positionsLength: number;
}): boolean {
  return params.phase === "reveal" && params.index + 1 >= params.positionsLength;
}

export function shouldConfirmLessonExit(params: {
  lessonId: string | null;
  phase: "play" | "summary" | "reveal" | "done";
}): boolean {
  return Boolean(params.lessonId && params.phase !== "done");
}
