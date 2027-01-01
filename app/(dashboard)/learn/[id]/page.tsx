"use client";
import { useState, useEffect, use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Arrival } from "@/components/welcome/arrival";
import { Player } from "@/components/course/player";
import { useCourseProgress } from "@/components/course/use-course-progress";
import { loadLesson } from "@/lib/api/course-client";
import { resume, type Catalog } from "@/lib/course/progress";
import type { Lesson } from "@/lib/course/model";

export default function Learn({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <LessonPage key={id} id={id} />;
}

function LessonPage({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const fromStart = params.get("start") === "beginning";
  const [opening] = useState<"joined" | "full">(() =>
    params.get("intro") === "joined" ? "joined" : "full",
  );
  const [loaded, set] = useState<{ lesson: Lesson; catalog: Catalog }>();
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const progress = useCourseProgress(loaded?.catalog ?? null);
  const close = () => router.push("/dashboard");
  useEffect(() => {
    const controller = new AbortController();
    // Don't issue a duplicate request when a mount is immediately discarded.
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void loadLesson(id, controller.signal)
        .then(({ lesson, revision }) => {
          if (!controller.signal.aborted)
            set({ lesson, catalog: { [id]: revision } });
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    });
    return () => controller.abort();
  }, [id, attempt]);
  useEffect(() => {
    if (!error) return;
    const tryAgain = () => {
      fail(false);
      retry((n) => n + 1);
    };
    window.addEventListener("online", tryAgain);
    return () => window.removeEventListener("online", tryAgain);
  }, [error]);
  const ready = !!loaded && !!progress;
  useEffect(() => {
    if (!fromStart || !ready) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("start");
    url.searchParams.delete("intro");
    window.history.replaceState(null, "", url);
  }, [ready, fromStart]);
  if (
    (!loaded || !progress) &&
    !error &&
    opening === "joined" &&
    id === "philidor"
  )
    return (
      <main className="firstVisit" aria-busy="true">
        <section>
          <div className="exhibit">
            <Arrival
              id="philidor"
              name="François-André Philidor"
              year={1749}
              joined
            />
          </div>
          <div className="welcomeCopy" />
          <div className="welcomeAction" />
        </section>
      </main>
    );
  if (!loaded || !progress)
    return (
      <div className="course grid place-items-center">
        {error ? (
          <div className="text-center">
            <p role="alert">This lesson couldn’t load.</p>
            <div className="mt-4">
              <button
                className="go"
                onClick={() => {
                  fail(false);
                  retry((n) => n + 1);
                }}
              >
                Try again
              </button>
              <button onClick={close}>Return to path</button>
            </div>
          </div>
        ) : (
          <span role="status">Loading lesson…</span>
        )}
      </div>
    );
  const total = loaded.lesson.scenes.length;
  return (
    <Player
      key={progress.owner ?? "guest"}
      opening={opening}
      startMuted={params.get("quiet") === "1"}
      lesson={loaded.lesson}
      start={fromStart ? 0 : resume(progress.rows[id], total)}
      close={close}
      practice={id === "philidor" && loaded.lesson.scenes.at(-1)?.section
        ? (quiet) => router.push("/learn/philidor/practice" + (quiet ? "?quiet=1" : ""))
        : undefined}
      report={(i) =>
        progress.report({
          lesson: id,
          revision: loaded.catalog[id],
          reached: i + 1,
          total,
        })
      }
    />
  );
}
