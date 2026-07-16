import { Suspense } from "react";
import type { Metadata } from "next";

import { RatingSparringClient } from "@/components/train/rating-sparring-client";

export const metadata: Metadata = {
  title: "Rating Sparring",
  description: "Train against real game positions selected from a practical rating band.",
  alternates: { canonical: "/train/rating-sparring" },
};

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
