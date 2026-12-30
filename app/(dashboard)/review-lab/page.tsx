import { Suspense } from "react";
import { StatsCoreCard } from "@/components/dashboard/stats-core-card";
import { TrainingDataProvider } from "@/components/dashboard/training-data-provider";

export const metadata = {
  title: "Review Lab",
};

export default function ReviewLabPage() {
  return (
    <TrainingDataProvider>
      <Suspense fallback={<p role="status">Checking your reviews…</p>}>
        <StatsCoreCard />
      </Suspense>
    </TrainingDataProvider>
  );
}
