"use client";
import { useState, useCallback, useId, useRef } from "react";
import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight, ChevronDown, X } from "lucide-react";
import { lessonStudies, type Study } from "@/lib/course/analysis";
import type { Lesson } from "@/lib/course/model";

export const Analysis = dynamic(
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
  studies,
}: {
  studies?: Map<number, Study>;
  lesson: Lesson;
  attempts: Record<number, string[]>;
  close: () => void;
}) {
  const [games] = useState(() => lessonStudies(lesson, attempts));
  const [cache] = useState(() => studies ?? new Map<number, Study>());
  const [index, pick] = useState(games.length - 1);
  const retain = useCallback(
    (study: Study) => {
      cache.set(index, study);
    },
    [cache, index],
  );
  const current = games[index];
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  return (
    <main className="lessonAnalysis">
      <header>
        <button aria-label="Leave lesson" onClick={close}>
          <X size={18} />
        </button>
        <nav aria-label="Lesson positions">
          <button aria-label="Previous position" disabled={!index} onClick={() => pick(index - 1)}>
            <ChevronLeft size={17} />
          </button>
          <button className="reviewTitle" popoverTarget={menuId}>
            <span>{current.base}</span>
            <small>{index + 1} / {games.length}</small>
            <ChevronDown size={14} />
          </button>
          <button aria-label="Next position" disabled={index === games.length - 1} onClick={() => pick(index + 1)}>
            <ChevronRight size={17} />
          </button>
          <div className="positionList" ref={menu} popover="auto" id={menuId}>
            {games.map(({ base }, i) => (
              <button key={i} aria-current={i === index} onClick={() => {
                menu.current?.hidePopover();
                pick(i);
              }}>
                <small>{i + 1}</small>{base}
              </button>
            ))}
          </div>
        </nav>
      </header>
      <Analysis
        key={index}
        initial={cache.get(index) ?? current.study}
        lessonPly={current.start} lessonEnd={studies ? current.start+(attempts[index]?.length??0) : undefined}
        retain={retain}
      />
    </main>
  );
}
