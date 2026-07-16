import { Suspense } from "react";
import type { Metadata } from "next";
import { TraditionalGtmClient } from "@/components/train/traditional-gtm-client";

export const metadata: Metadata = {
  title: "Traditional Guess The Move",
  description: "Replay complete games and find each move that was played.",
  alternates: { canonical: "/train/guess-the-move" },
};

export default function TraditionalGuessTheMovePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 text-sm font-semibold text-white/60">
          Loading Guess The Move...
        </div>
      }
    >
      <TraditionalGtmClient />
    </Suspense>
  );
}
