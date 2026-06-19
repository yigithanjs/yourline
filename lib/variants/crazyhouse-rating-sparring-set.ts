import type { CrazyhouseRatingSparringGameMetadata } from "@/lib/crazyhouse-rating-sparring";
import { CRAZYHOUSE_RATING_SPARRING_CONFIG } from "@/lib/variants/variant-rating-sparring-config";
import {
  buildVariantRatingSparringSet,
  type VariantRatingSparringMoment,
  type VariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-set";

export type CrazyhouseRatingSparringMoment = VariantRatingSparringMoment;
export type CrazyhouseRatingSparringSet =
  VariantRatingSparringSet<CrazyhouseRatingSparringGameMetadata>;

export function buildCrazyhouseRatingSparringSet({
  metadata,
  pgn,
  random,
}: {
  metadata: CrazyhouseRatingSparringGameMetadata;
  pgn: string;
  random?: () => number;
}): Promise<CrazyhouseRatingSparringSet> {
  return buildVariantRatingSparringSet({
    config: CRAZYHOUSE_RATING_SPARRING_CONFIG,
    metadata,
    pgn,
    random,
  });
}
