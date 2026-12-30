"use client";
import { useTrainingOwner } from "./training-account";

import { VariantRatingSparringSession } from "@/components/train/variant-rating-sparring-session";
import { incrementVariantRatingSparringCloudProgress } from "@/lib/variants/variant-rating-sparring-cloud-progress";
import type { AtomicRatingSparringProgress } from "@/lib/variants/atomic-rating-sparring-progress";
import type { AtomicRatingSparringSet } from "@/lib/variants/atomic-rating-sparring-set";
import { ATOMIC_RATING_SPARRING_PRESENTATION } from "@/lib/variants/atomic-rating-sparring-presentation";
import { ATOMIC_RATING_SPARRING_CONFIG } from "@/lib/variants/variant-rating-sparring-config";

export function AtomicRatingSparringSession({
  initialProgress,
  onExit,
  set,
}: {
  initialProgress: AtomicRatingSparringProgress;
  onExit: () => void;
  set: AtomicRatingSparringSet;
}) {
  const owner = useTrainingOwner();
  return (
    <VariantRatingSparringSession
      config={ATOMIC_RATING_SPARRING_CONFIG}
      initialProgress={{ ...initialProgress, variant: "atomic" }}
      onCloudProgress={(params) => {
        void incrementVariantRatingSparringCloudProgress({ ...params, variant: "atomic" }, owner);
      }}
      onExit={onExit}
      presentation={ATOMIC_RATING_SPARRING_PRESENTATION}
      set={set}
    />
  );
}
