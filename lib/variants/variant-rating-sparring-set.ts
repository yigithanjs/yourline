import { replayVariantPgn } from "@/lib/variants/ffish-runtime";
import type {
  VariantReplayMoment,
  VariantReplayMove,
  VariantSide,
} from "@/lib/variants/variant-runtime-types";
import type { VariantRatingSparringConfig } from "@/lib/variants/variant-rating-sparring-config";
import {
  selectRandomVariantMoments,
  type SelectVariantMomentsOptions,
} from "@/lib/variants/variant-moment-selection";

export type VariantRatingSparringMetadata = {
  black: string;
  trainSide: VariantSide;
  white: string;
};

export type VariantRatingSparringMoment = {
  fen: string;
  masterLineUci: string[];
  ply: number;
};

export type VariantRatingSparringSet<
  TMetadata extends VariantRatingSparringMetadata,
  TMove extends VariantReplayMove = VariantReplayMove,
> = {
  fullGameFens: string[];
  fullGameMoves: TMove[];
  id: string;
  metadata: TMetadata;
  moments: VariantRatingSparringMoment[];
  title: string;
};

type MomentSelectionPolicy = Omit<SelectVariantMomentsOptions, "random" | "trainSide">;

type BuildVariantRatingSparringSetParams<TMetadata extends VariantRatingSparringMetadata> = {
  config: VariantRatingSparringConfig;
  fallbackMomentPolicy?: MomentSelectionPolicy | null;
  metadata: TMetadata;
  momentPolicy?: MomentSelectionPolicy;
  pgn: string;
  random?: () => number;
  wasmBinary?: Uint8Array;
};

export function buildVariantRatingSparringSet<
  TMetadata extends VariantRatingSparringMetadata,
  TMove extends VariantReplayMove,
>(
  params: BuildVariantRatingSparringSetParams<TMetadata> & {
    normalizeReplayMoves: (moves: VariantReplayMove[]) => TMove[];
  },
): Promise<VariantRatingSparringSet<TMetadata, TMove>>;

export function buildVariantRatingSparringSet<TMetadata extends VariantRatingSparringMetadata>(
  params: BuildVariantRatingSparringSetParams<TMetadata>,
): Promise<VariantRatingSparringSet<TMetadata>>;

export async function buildVariantRatingSparringSet<
  TMetadata extends VariantRatingSparringMetadata,
>({
  config,
  fallbackMomentPolicy,
  metadata,
  momentPolicy,
  normalizeReplayMoves,
  pgn,
  random,
  wasmBinary,
}: BuildVariantRatingSparringSetParams<TMetadata> & {
  normalizeReplayMoves?: (moves: VariantReplayMove[]) => VariantReplayMove[];
}): Promise<VariantRatingSparringSet<TMetadata>> {
  const replay = await replayVariantPgn({ pgn, variant: config.variant, wasmBinary });
  const primaryPolicy = momentPolicy ?? config.momentSelection.primary;
  const resolvedFallbackPolicy =
    fallbackMomentPolicy === undefined ? config.momentSelection.fallback : fallbackMomentPolicy;
  const selectMoments = (policy?: MomentSelectionPolicy) =>
    selectRandomVariantMoments(replay.moments, {
      ...policy,
      random,
      trainSide: metadata.trainSide,
    });

  let selectedMoments: VariantReplayMoment[];
  try {
    selectedMoments = selectMoments(primaryPolicy);
  } catch (error) {
    if (!resolvedFallbackPolicy) throw error;
    selectedMoments = selectMoments(resolvedFallbackPolicy);
  }

  return {
    fullGameFens: replay.fens,
    fullGameMoves: normalizeReplayMoves ? normalizeReplayMoves(replay.moves) : replay.moves,
    id: `${config.idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    metadata,
    moments: selectedMoments.map((moment) => ({
      fen: moment.fen,
      masterLineUci: moment.masterLineUci,
      ply: moment.ply,
    })),
    title: `${config.titlePrefix}: ${metadata.white} vs ${metadata.black}`,
  };
}
