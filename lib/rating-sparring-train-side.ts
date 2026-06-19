export type RatingSparringTrainSide = "white" | "black";

export function resolvePreferredRatingSparringSide(
  result: string | null,
  fallback: RatingSparringTrainSide,
): RatingSparringTrainSide {
  if (result === "1-0") return "white";
  if (result === "0-1") return "black";
  return fallback;
}
