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

export const ATOMIC_RATING_SPARRING_MIN_BUCKET = VARIANT_RATING_SPARRING_MIN_BUCKET;
export const ATOMIC_RATING_SPARRING_MAX_BUCKET = VARIANT_RATING_SPARRING_MAX_BUCKET;
export const ATOMIC_RATING_SPARRING_BUCKET_STEP = VARIANT_RATING_SPARRING_BUCKET_STEP;

export type AtomicRatingSparringTrainAs = VariantRatingSparringTrainAs;
export type AtomicRatingSparringSpeed = VariantRatingSparringSpeed;
export type AtomicRatingSparringGameMetadata = VariantRatingSparringGameMetadata<"atomic">;
export type AtomicRatingSparringSelection = VariantRatingSparringSelection<"atomic">;
export type AtomicRatingSparringSelectionDependencies = VariantRatingSparringSelectionDependencies;

export function normalizeAtomicRatingSparringTrainAs(value: string | null): AtomicRatingSparringTrainAs {
  return normalizeVariantRatingSparringTrainAs(value);
}

export function normalizeAtomicRatingSparringBucket(value: string | null): Promise<number | null> {
  return normalizeVariantRatingSparringBucket("atomic", value);
}

export function selectAtomicRatingSparringGame(
  params: { bucket: number; trainAs: AtomicRatingSparringTrainAs },
  dependencies: AtomicRatingSparringSelectionDependencies = {},
): Promise<AtomicRatingSparringSelection | null> {
  return selectVariantRatingSparringGame({ variant: "atomic", ...params }, dependencies);
}
