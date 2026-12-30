"use client";
import { useTrainingOwner } from "./training-account";

import { VariantRatingSparringSession } from "@/components/train/variant-rating-sparring-session";
import { CRAZYHOUSE_RATING_SPARRING_PRESENTATION } from "@/lib/variants/crazyhouse-rating-sparring-presentation";
import type { CrazyhouseRatingSparringSet } from "@/lib/variants/crazyhouse-rating-sparring-set";
import { CRAZYHOUSE_RATING_SPARRING_CONFIG } from "@/lib/variants/variant-rating-sparring-config";
import { incrementVariantRatingSparringCloudProgress } from "@/lib/variants/variant-rating-sparring-cloud-progress";
import type { VariantRatingSparringProgress } from "@/lib/variants/variant-rating-sparring-progress";

export function CrazyhouseRatingSparringSession({
  initialProgress,
  onExit,
  set,
}: {
  initialProgress: VariantRatingSparringProgress;
  onExit: () => void;
  set: CrazyhouseRatingSparringSet;
}) {
  const owner = useTrainingOwner();
  return (
    <VariantRatingSparringSession
      config={CRAZYHOUSE_RATING_SPARRING_CONFIG}
      initialProgress={initialProgress}
      onCloudProgress={(params) => {
        void incrementVariantRatingSparringCloudProgress({ ...params, variant: "crazyhouse" }, owner);
      }}
      onExit={onExit}
      presentation={CRAZYHOUSE_RATING_SPARRING_PRESENTATION}
      set={set}
    />
  );
}
