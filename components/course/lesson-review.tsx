"use client";
import { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { X } from "lucide-react";
import { lessonStudies, type Study } from "@/lib/course/analysis";
import type { Lesson } from "@/lib/course/model";

const Analysis = dynamic(
  () =>
    import("@/components/analysis-board/analysis-board-client").then(
      (m) => m.AnalysisBoardClient,
    ),
  { ssr: false, loading: () => <p role="status">Opening analysis…</p> },
);
export function LessonReview({
  lesson,
  attempts,
  close,
}: {
  lesson: Lesson;
  attempts: Record<number, string[]>;
  close: () => void;
}) {
  const [games] = useState(() => lessonStudies(lesson, attempts));
  const [cache] = useState(() => new Map<number, Study>());
  const [index, pick] = useState(games.length - 1);
  const retain = useCallback(
    (study: Study) => {
      cache.set(index, study);
    },
    [cache, index],
  );
  const current = games[index];
  return (
    <main className="lessonAnalysis">
      <header>
        <button aria-label="Leave lesson" onClick={close}>
          <X size={18} />
        </button>
        {games.map(({ base }, i) => (
          <button key={i} aria-pressed={i === index} onClick={() => pick(i)}>
            {base}
          </button>
        ))}
        <button onClick={close}>Back to path</button>
      </header>
      <Analysis
        key={index}
        initial={cache.get(index) ?? current.study}
        lessonPly={current.start}
        retain={retain}
      />
    </main>
  );
}
