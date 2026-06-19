import {
  VARIANT_RATING_SPARRING_BUCKET_STEP,
  VARIANT_RATING_SPARRING_MAX_BUCKET,
  VARIANT_RATING_SPARRING_MIN_BUCKET,
  normalizeVariantRatingSparringBucket,
  normalizeVariantRatingSparringTrainAs,
  selectVariantRatingSparringGame,
  type VariantRatingSparringGameMetadata,
  type VariantRatingSparringSelection,
  type VariantRatingSparringSelectionDependencies,
  type VariantRatingSparringSpeed,
  type VariantRatingSparringTrainAs,
} from "@/lib/variant-rating-sparring";

export const CRAZYHOUSE_RATING_SPARRING_MIN_BUCKET = VARIANT_RATING_SPARRING_MIN_BUCKET;
export const CRAZYHOUSE_RATING_SPARRING_MAX_BUCKET = VARIANT_RATING_SPARRING_MAX_BUCKET;
export const CRAZYHOUSE_RATING_SPARRING_BUCKET_STEP = VARIANT_RATING_SPARRING_BUCKET_STEP;

export type CrazyhouseRatingSparringTrainAs = VariantRatingSparringTrainAs;
export type CrazyhouseRatingSparringSpeed = VariantRatingSparringSpeed;
export type CrazyhouseRatingSparringGameMetadata = VariantRatingSparringGameMetadata<"crazyhouse">;
export type CrazyhouseRatingSparringSelection = VariantRatingSparringSelection<"crazyhouse">;
export type CrazyhouseRatingSparringSelectionDependencies = VariantRatingSparringSelectionDependencies;

export function normalizeCrazyhouseRatingSparringTrainAs(
  value: string | null,
): CrazyhouseRatingSparringTrainAs {
  return normalizeVariantRatingSparringTrainAs(value);
}

export function normalizeCrazyhouseRatingSparringBucket(value: string | null): Promise<number | null> {
  return normalizeVariantRatingSparringBucket("crazyhouse", value);
}

export function selectCrazyhouseRatingSparringGame(
  params: { bucket: number; trainAs: CrazyhouseRatingSparringTrainAs },
  dependencies: CrazyhouseRatingSparringSelectionDependencies = {},
): Promise<CrazyhouseRatingSparringSelection | null> {
  return selectVariantRatingSparringGame({ variant: "crazyhouse", ...params }, dependencies);
}
