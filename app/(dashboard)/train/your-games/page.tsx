import { Suspense } from "react";
import { YourGamesTrainingContent } from "@/components/train/your-games-training-content";

export default function YourGamesTrainingPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-7xl rounded-xl border border-white/10 bg-[#151515] p-5 text-sm text-white/65">
          Loading your games trainer...
        </div>
      }
    >
      <YourGamesTrainingContent />
    </Suspense>
  );
}
