export function turnFromFen(fen: string): "w" | "b" {
  const parts = fen.trim().split(/\s+/);
  return parts[1] === "b" ? "b" : "w";
}

export function scoreToWhitePerspective(scoreCp: number | null, fen: string): number | null {
  if (scoreCp === null) return null;
  return turnFromFen(fen) === "b" ? -scoreCp : scoreCp;
}

export function mateToWhitePerspective(mateIn: number | null, fen: string): number | null {
  if (mateIn === null) return null;
  return turnFromFen(fen) === "b" ? -mateIn : mateIn;
}
