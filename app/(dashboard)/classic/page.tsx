import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import { TrainingDataProvider } from "@/components/dashboard/training-data-provider";
import { UnitPathContainer } from "@/components/dashboard/unit-path";

export const metadata = {
  title: "Yourline Classic",
  alternates: { canonical: "/classic" },
};

export default function ClassicPage() {
  return (
    <div className="journeyLayout flex min-h-screen bg-[#141312]">
      <Suspense fallback={<div className="hidden w-[92px] shrink-0 lg:block" />}>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 flex-1 px-3 pb-24 sm:px-6">
        <header className="mx-auto max-w-2xl pt-10 pb-3 text-center">
          <h1 className="font-serif text-3xl text-[#f4e6cf]">Yourline Classic</h1>
          <p className="mt-2 text-sm text-[#bfb2a1]">Play a few moves, then compare your line with the game.</p>
        </header>
        <TrainingDataProvider>
          <Suspense fallback={<p role="status">Loading Classic…</p>}>
            <UnitPathContainer />
          </Suspense>
        </TrainingDataProvider>
      </main>
    </div>
  );
}
