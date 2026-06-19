import { Suspense } from "react";
import { AnalysisBoardClient } from "@/components/analysis-board/analysis-board-client";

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
