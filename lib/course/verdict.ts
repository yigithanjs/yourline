import {
  classifySeverityFromWinDrop,
  computeWinPercentFromCp,
} from "@/lib/quick-play-feedback";

export const badges = {
  master: ["♛", "Matched the master"],
  best: ["★", "Best move"],
  okay: ["OK", "Okay"],
  inaccuracy: ["?!", "Inaccuracy"],
  mistake: ["?", "Mistake"],
  blunder: ["??", "Blunder"],
} as const;
export type Verdict = keyof typeof badges;
export function gradeMove(
  side: "white" | "black",
  before: number | null,
  after: number | null,
): Verdict | null {
  if (
    before === null ||
    after === null ||
    !Number.isFinite(before) ||
    !Number.isFinite(after)
  )
    return null;
  const sign = side === "white" ? 1 : -1;
  const grade = classifySeverityFromWinDrop(
    computeWinPercentFromCp(before * sign) -
      computeWinPercentFromCp(after * sign),
  );
  return grade === "neutral" ? "okay" : grade;
}
