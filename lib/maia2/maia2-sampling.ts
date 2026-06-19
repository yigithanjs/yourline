export type Maia2Move = {
  uci: string;
  probability: number;
};

export type Maia2SamplingOptions = {
  sampling?: "top" | "topK";
  topK?: number;
  temperature?: number;
  seed?: string;
};

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: string): number {
  let state = hashSeed(seed) || 1;
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return ((state >>> 0) % 1_000_000) / 1_000_000;
}

export function sampleMaia2Move(
  moves: Maia2Move[],
  options: Maia2SamplingOptions = {},
): Maia2Move | null {
  if (moves.length === 0) return null;
  if (options.sampling === "top") return moves[0] ?? null;

  const topK = Math.max(1, Math.min(moves.length, Math.round(options.topK ?? 8)));
  const temperature = Math.max(0.05, options.temperature ?? 1);
  const candidates = moves.slice(0, topK);
  const weights = candidates.map((move) => Math.pow(Math.max(move.probability, 0), 1 / temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return candidates[0] ?? null;

  const roll = (options.seed ? seededRandom(options.seed) : Math.random()) * total;
  let cumulative = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    cumulative += weights[i] ?? 0;
    if (roll <= cumulative) return candidates[i] ?? null;
  }
  return candidates[candidates.length - 1] ?? null;
}

