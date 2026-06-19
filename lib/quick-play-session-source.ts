export type QuickPlaySessionSource = {
  mode: "quick_play" | "set" | "focus" | "guest_trial" | "custom_pgn";
  setId?: string | null;
  setTitle?: string | null;
  lessonId?: string | null;
  lessonTitle?: string | null;
  ratingSparring?: {
    sampledRating: number;
    trainSide: "white" | "black";
    whiteRating: number;
    blackRating: number;
  } | null;
};

export function buildLessonRestartHref(params: {
  lessonId: string;
  currentHref?: string | null;
}): string {
  const { lessonId, currentHref } = params;
  if (!currentHref) {
    return `/train/lesson/${lessonId}?cycle=1`;
  }
  const current = new URL(currentHref);
  const rawCycle = current.searchParams.get("cycle");
  const parsedCycle = rawCycle ? Number(rawCycle) : 0;
  const nextCycle = Number.isFinite(parsedCycle) ? Math.max(0, Math.floor(parsedCycle)) + 1 : 1;
  current.searchParams.set("cycle", String(nextCycle));
  current.pathname = `/train/lesson/${lessonId}`;
  return `${current.pathname}?${current.searchParams.toString()}`;
}

export function resolveLessonRestartId(
  sessionSource: Pick<QuickPlaySessionSource, "mode" | "lessonId" | "setId"> | null | undefined,
): string | null {
  if (!sessionSource) return null;
  if (sessionSource.lessonId) return sessionSource.lessonId;
  if (sessionSource.mode !== "set" || !sessionSource.setId) return null;
  if (sessionSource.setId.startsWith("lesson:")) {
    return sessionSource.setId.slice("lesson:".length);
  }
  if (sessionSource.setId.startsWith("tp-")) {
    return sessionSource.setId.slice(3);
  }
  return null;
}
