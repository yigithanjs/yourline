import { Suspense } from "react";

import { RatingSparringClient } from "@/components/train/rating-sparring-client";

export default function RatingSparringPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 text-sm font-semibold text-white/60">
          Loading rating sparring...
        </div>
      }
    >
      <RatingSparringClient />
    </Suspense>
  );
}
