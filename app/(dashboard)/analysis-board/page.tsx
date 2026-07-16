import { Suspense } from "react";
import type { Metadata } from "next";
import { AnalysisBoardClient } from "@/components/analysis-board/analysis-board-client";

export const metadata: Metadata = {
  title: "Analysis Board",
  description: "Explore chess positions with local engine analysis and saved variations.",
  alternates: { canonical: "/analysis-board" },
};

export default function AnalysisBoardPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-white/10 bg-[#151515] p-5 text-sm text-white/65">
          Loading analysis board...
        </div>
      }
    >
      <AnalysisBoardClient />
    </Suspense>
  );
}
