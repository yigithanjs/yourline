import { Suspense } from "react";
import { StatsCoreCard } from "@/components/dashboard/stats-core-card";
import { TrainingDataProvider } from "@/components/dashboard/training-data-provider";
import { StatsPageHeader } from "@/components/dashboard/stats-page-header";

export const metadata = {
  title: "Review Lab",
};

function ReviewLabContent() {
  return (
    <section>
      <StatsCoreCard />
    </section>
  );
}

function ReviewLabFallback() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-white/10 bg-[#151515] p-4"
          />
        ))}
      </div>
      <div className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
    </div>
  );
}

export default function ReviewLabPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <StatsPageHeader />

      <TrainingDataProvider>
        <Suspense fallback={<ReviewLabFallback />}>
          <ReviewLabContent />
        </Suspense>
      </TrainingDataProvider>
    </div>
  );
}
