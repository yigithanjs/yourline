import type {
  VariantReplayMoment,
  VariantSide,
} from "@/lib/variants/variant-runtime-types";

export type SelectVariantMomentsOptions = {
  minContinuationPlies?: number;
  minStartPly?: number;
  minPlyGap?: number;
  random?: () => number;
  targetCount?: number;
  trainSide: VariantSide;
};

function shuffle<T>(values: T[], random: () => number): T[] {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export function selectRandomVariantMoments(
  moments: VariantReplayMoment[],
  options: SelectVariantMomentsOptions,
): VariantReplayMoment[] {
  const targetCount = Math.max(1, options.targetCount ?? 4);
  const minPlyGap = Math.max(1, options.minPlyGap ?? 8);
  const minContinuationPlies = Math.max(1, options.minContinuationPlies ?? 4);
  const minStartPly = Math.max(0, options.minStartPly ?? 12);
  const random = options.random ?? Math.random;
  const candidates = moments.filter(
    (moment) =>
      moment.sideToMove === options.trainSide &&
      moment.ply >= minStartPly &&
      !moment.gameOver &&
      moment.legalMoveCount > 0 &&
      moment.masterLineUci.length >= minContinuationPlies,
  );
  const selected: VariantReplayMoment[] = [];

  const firstPly = candidates[0]?.ply ?? 0;
  const lastPly = candidates.at(-1)?.ply ?? firstPly;
  const phaseWidth = Math.max(1, (lastPly - firstPly + 1) / targetCount);
  for (let phase = 0; phase < targetCount; phase += 1) {
    const phaseStart = firstPly + phase * phaseWidth;
    const phaseEnd = phase === targetCount - 1 ? Number.POSITIVE_INFINITY : phaseStart + phaseWidth;
    const phaseCandidates = shuffle(
      candidates.filter((candidate) => candidate.ply >= phaseStart && candidate.ply < phaseEnd),
      random,
    );
    const candidate = phaseCandidates.find((entry) =>
      selected.every((moment) => Math.abs(moment.ply - entry.ply) >= minPlyGap),
    );
    if (candidate) selected.push(candidate);
  }

  for (const candidate of shuffle(candidates, random)) {
    if (selected.length >= targetCount) break;
    if (selected.some((moment) => moment.ply === candidate.ply)) continue;
    if (selected.every((moment) => Math.abs(moment.ply - candidate.ply) >= minPlyGap)) {
      selected.push(candidate);
    }
    if (selected.length >= targetCount) break;
  }

  if (selected.length < targetCount) {
    throw new Error(`This variant game is too short to make ${targetCount} training positions.`);
  }

  return selected.sort((left, right) => left.ply - right.ply);
}
