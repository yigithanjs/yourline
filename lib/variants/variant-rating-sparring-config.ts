import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";
import type { VariantTrendScoringPolicy } from "@/lib/variants/variant-trend-scoring";

export type VariantRatingSparringCapabilities = {
  drops: boolean;
  explosionAnimation: boolean;
  explosionSound: boolean;
  freeReviewPlay: true;
  maia: false;
  notation: true;
  pockets: boolean;
};

export type VariantRatingSparringConfig = {
  capabilities: VariantRatingSparringCapabilities;
  idPrefix: string;
  label: string;
  momentSelection: {
    fallback: {
      minContinuationPlies: number;
      minPlyGap: number;
      minStartPly: number;
    };
    primary: {
      minContinuationPlies: number;
      minPlyGap: number;
      minStartPly: number;
    };
  };
  reviewAnalysisDepth: number;
  scoring:
    | { mode: "unscored"; notice: string }
    | { mode: "accuracy" }
    | { mode: "trend"; policy: VariantTrendScoringPolicy };
  titlePrefix: string;
  variant: SupportedVariant;
};

export const ATOMIC_RATING_SPARRING_CONFIG = {
  capabilities: {
    drops: false,
    explosionAnimation: true,
    explosionSound: true,
    freeReviewPlay: true,
    maia: false,
    notation: true,
    pockets: false,
  },
  idPrefix: "atomic-rating-sparring",
  label: "Atomic",
  momentSelection: {
    fallback: { minContinuationPlies: 4, minPlyGap: 4, minStartPly: 12 },
    primary: { minContinuationPlies: 7, minPlyGap: 10, minStartPly: 16 },
  },
  reviewAnalysisDepth: 12,
  scoring: {
    mode: "unscored",
    notice: "Atomic scoring is still being calibrated.",
  },
  titlePrefix: "Atomic",
  variant: "atomic",
} as const satisfies VariantRatingSparringConfig;

export const CRAZYHOUSE_TREND_SCORING_POLICY = {
  advantageCp: 600,
  declineSoftCp: 250,
  declineStrongCp: 500,
  forcedLossStatePenalty: 0,
  hysteresisCp: 100,
  momentumModerateAdjustment: 8,
  momentumModerateCp: 150,
  momentumStrongAdjustment: 15,
  momentumStrongCp: 400,
  outplayMargin: 2,
  scoringDepth: 10,
  severeStatePenalty: 3,
  slightAdvantageCp: 150,
  verificationDepth: 12,
} as const satisfies VariantTrendScoringPolicy;

export const CRAZYHOUSE_RATING_SPARRING_CONFIG = {
  capabilities: {
    drops: true,
    explosionAnimation: false,
    explosionSound: false,
    freeReviewPlay: true,
    maia: false,
    notation: true,
    pockets: true,
  },
  idPrefix: "crazyhouse-rating-sparring",
  label: "Crazyhouse",
  momentSelection: {
    fallback: { minContinuationPlies: 4, minPlyGap: 4, minStartPly: 12 },
    primary: { minContinuationPlies: 7, minPlyGap: 12, minStartPly: 20 },
  },
  reviewAnalysisDepth: 14,
  scoring: {
    mode: "unscored",
    notice: "Crazyhouse scoring is still being calibrated.",
  },
  titlePrefix: "Crazyhouse",
  variant: "crazyhouse",
} as const satisfies VariantRatingSparringConfig;
