import { Suspense } from "react";
import { AdaptiveFocusTrainClient } from "@/components/train/adaptive-focus-train-client";

function LoadingState() {
  return (
    <div className="w-full flex items-center justify-center min-h-[400px]">
      <div className="text-white/60 text-sm">Loading focus set...</div>
    </div>
  );
}

export default function FocusTrainPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <AdaptiveFocusTrainClient mode="focus" />
    </Suspense>
  );
}
