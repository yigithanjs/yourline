import type { AtomicRatingSparringGameMetadata } from "@/lib/atomic-rating-sparring";
import { requireVariantBoardReplayMoves } from "@/lib/variants/variant-move";
import type { VariantBoardReplayMove } from "@/lib/variants/variant-runtime-types";
import { ATOMIC_RATING_SPARRING_CONFIG } from "@/lib/variants/variant-rating-sparring-config";
import {
  buildVariantRatingSparringSet,
  type VariantRatingSparringMoment,
  type VariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-set";

export type AtomicRatingSparringMoment = VariantRatingSparringMoment;

export type AtomicRatingSparringSet = VariantRatingSparringSet<
  AtomicRatingSparringGameMetadata,
  VariantBoardReplayMove
>;

export async function buildAtomicRatingSparringSet({
  metadata,
  pgn,
  random,
}: {
  metadata: AtomicRatingSparringGameMetadata;
  pgn: string;
  random?: () => number;
}): Promise<AtomicRatingSparringSet> {
  return buildVariantRatingSparringSet({
    config: ATOMIC_RATING_SPARRING_CONFIG,
    metadata,
    normalizeReplayMoves: (moves) =>
      requireVariantBoardReplayMoves(moves, "Atomic Rating Sparring game"),
    pgn,
    random,
  });
}
