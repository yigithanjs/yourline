import Link from "next/link";
import { Suspense } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import { LessonLoadingCard } from "@/components/train/lesson-loading-card";
import {
  getCachedLessonPositionPool,
  pickRotatingPositionsFromPool,
} from "@/lib/position-pack-cache";
import { findTrainingPathLesson } from "@/lib/training-path-lessons";
import { createClient } from "@/lib/supabase/server";

function LoadingState() {
  return <LessonLoadingCard />;
}

function EmptyState({ unitTitle, lessonTitle }: { unitTitle: string; lessonTitle: string }) {
  return (
    <div className="max-w-3xl mx-auto rounded-xl border border-white/10 bg-[#141414] p-6 sm:p-8">
      <h1 className="text-white text-xl sm:text-2xl font-semibold mb-1">{lessonTitle}</h1>
      <p className="text-white/50 text-xs uppercase tracking-[0.08em] mb-3">{unitTitle}</p>
      <p className="text-white/70 text-sm sm:text-base mb-6">
        This lesson does not have enough matching positions yet. Try another lesson while this
        section is being expanded.
      </p>
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-md border border-white/15 px-4 py-2 text-sm text-white/85 hover:bg-white/5"
        >
          Back to Mastery Path
        </Link>
        <Link
          href="/train/quick-play"
          className="inline-flex items-center justify-center rounded-md border border-emerald-300/20 bg-emerald-500/15 px-4 py-2 text-sm text-emerald-100 hover:bg-emerald-500/20"
        >
          Quick play
        </Link>
      </div>
    </div>
  );
}

type LessonPageProps = {
  params: Promise<{ lessonId: string }>;
  searchParams: Promise<{ cycle?: string | string[] }>;
};

function parseCycle(value: string | string[] | undefined): number {
  if (Array.isArray(value)) {
    return parseCycle(value[0]);
  }
  if (!value) return -1;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return -1;
  return Math.max(0, Math.floor(numeric));
}

async function LessonRouteContent({ params, searchParams }: LessonPageProps) {
  noStore();

  const { lessonId } = await params;
  const query = await searchParams;
  const cycle = parseCycle(query?.cycle);
  const resolved = findTrainingPathLesson(lessonId);
  if (!resolved) {
    notFound();
  }

  const { lesson, unit } = resolved;
  const now = Date.now();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const nextPath = `/train/lesson/${lesson.id}${cycle >= 0 ? `?cycle=${cycle}` : ""}`;
    redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`);
  }

  const effectiveCycle = cycle >= 0 ? cycle : Math.floor(now / 1000);

  const pool = await getCachedLessonPositionPool({
    lessonId: lesson.id,
    filters: lesson.filters,
    targetCount: lesson.targetCount,
    now,
  });
  const positions = pickRotatingPositionsFromPool({
    pool,
    targetCount: lesson.targetCount,
    seedKey: `lesson:${lesson.id}:${new Date(now).toISOString().slice(0, 10)}:${user.id}`,
    cycle: effectiveCycle,
  });

  if (positions.length === 0) {
    return <EmptyState lessonTitle={lesson.title} unitTitle={unit.title} />;
  }

  return (
    <QuickPlayClient
      positions={positions}
      sessionSource={{
        mode: "set",
        setId: `lesson:${lesson.id}`,
        setTitle: lesson.title,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      }}
    />
  );
}

export default function LessonPage({ params, searchParams }: LessonPageProps) {
  return (
    <div className="w-full">
      <Suspense fallback={<LoadingState />}>
        <LessonRouteContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
