import { Suspense } from "react";
import { AdaptiveFocusTrainClient } from "@/components/train/adaptive-focus-train-client";

function LoadingState() {
  return (
    <div className="w-full flex items-center justify-center min-h-[400px]">
      <div className="text-white/60 text-sm">Loading fix pack...</div>
    </div>
  );
}

export default function FixPackTrainPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <AdaptiveFocusTrainClient mode="fix_pack" />
    </Suspense>
  );
}
