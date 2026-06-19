import { Chess } from "chess.js";

export type VariationMoveLike = {
  from: string;
  to: string;
  promotion?: string | null;
};

export function toVariationMoveKey(move: VariationMoveLike): string {
  return `${move.from}${move.to}${(move.promotion ?? "").toLowerCase()}`;
}

export function toVariationSequenceKey(moves: VariationMoveLike[]): string {
  return moves.map(toVariationMoveKey).join(",");
}

export function areVariationSequencesEqual(
  first: VariationMoveLike[],
  second: VariationMoveLike[],
): boolean {
  if (first.length !== second.length) return false;
  for (let i = 0; i < first.length; i += 1) {
    const a = first[i];
    const b = second[i];
    if (!a || !b) return false;
    if (toVariationMoveKey(a) !== toVariationMoveKey(b)) return false;
  }
  return true;
}

export function stableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash +=
      (hash << 1) +
      (hash << 4) +
      (hash << 7) +
      (hash << 8) +
      (hash << 24);
  }
  return (hash >>> 0).toString(36);
}

export function createVariationLineId(anchor: string, moves: VariationMoveLike[]): string {
  const sequence = toVariationSequenceKey(moves);
  return `var_${stableHash(`${anchor}|${sequence}`)}`;
}

export function validateVariation(baseFen: string, moves: VariationMoveLike[]): boolean {
  const chess = new Chess();
  try {
    chess.load(baseFen);
  } catch {
    return false;
  }

  for (const move of moves) {
    try {
      const applied = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion ?? undefined,
      });
      if (!applied) return false;
    } catch {
      return false;
    }
  }

  return true;
}
