import { Suspense } from "react";
import { ReviewDueTrainClient } from "@/components/train/review-due-train-client";

function LoadingState() {
  return (
    <div className="w-full flex items-center justify-center min-h-[400px]">
      <div className="text-white/60 text-sm">Preparing review queue...</div>
    </div>
  );
}

export default function ReviewDueTrainPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <ReviewDueTrainClient />
    </Suspense>
  );
}
