"use client";
import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { lessonStudies, type Study } from "@/lib/course/analysis";
import {
  drills,
  practiceLesson,
  sharedMoves,
} from "@/lib/course/philidor-practice";
import { analysisBoardMainAnnotationKey } from "@/lib/analysis-board-notation";
import { Analysis } from "./lesson-review";

const notes = [
  [
    1,
    "The pawn on c4 closes the a2 bishop's diagonal. After b4, Philidor can support it with b5.",
  ],
  [
    3,
    "If White exchanges on d5, Philidor can put his knight there with an attack on the queen.",
  ],
  [
    1,
    "Philidor offers his f-pawn for White's central e-pawn, keeping both of his centre pawns.",
  ],
] as const;

export function practiceStudies() {
  return new Map(
    lessonStudies(practiceLesson, {}).map(({ start, study }, i) => {
      const [offset, note] = notes[i];
      study.annotations[analysisBoardMainAnnotationKey(start + offset)] = note;
      return [i, study] as const;
    }),
  );
}

export type Focus = { student: boolean; count: number };

export function PracticeReview({
  index,
  studies,
  line,
  focus,
  back,
  advance,
}: {
  index: number;
  line: string[];
  studies: Map<number, Study>;
  focus: Focus;
  back: () => void;
  advance: () => void;
}) {
  const [game] = useState(
    () => lessonStudies(practiceLesson, { [index]: line })[index],
  );
  const { start, study } = game;
  const shared = sharedMoves(index, line);
  const split = start + shared;
  const branch = Object.values(study.variationGroups)
    .flatMap((g) => g.lines)
    .find((l) => l.studentSteps);
  function target({ student, count }: Focus): Study["cursor"] {
    return student && branch && count > shared
      ? {
          kind: "variation",
          anchorPly: split,
          lineId: branch.id,
          step: count - shared,
        }
      : { kind: "mainline", ply: start + count };
  }
  const [initial] = useState(() => {
    const saved = studies.get(index)!;
    return {
      ...saved,
      variationGroups: { ...study.variationGroups, ...saved.variationGroups },
      cursor: target(focus),
    };
  });
  return (
    <main className="lessonAnalysis practiceAnalysis">
      <Analysis
        initial={initial}
        retain={(snapshot) => {
          studies.set(index, snapshot);
        }}
        lessonPly={start}
        reviewHeader={(cursor, jump) => (
          <div className="studyBar">
            <button aria-label="Back to comparison" onClick={back}>
              <ChevronLeft size={18} />
              <span>{drills[index].opponent}</span>
            </button>
            <div>
              <button
                aria-pressed={cursor.kind === "mainline"}
                onClick={() =>
                  jump(
                    target({
                      student: false,
                      count: branch ? shared + 1 : line.length,
                    }),
                  )
                }
              >
                {branch ? "Philidor" : "Same line"}
              </button>
              {branch && (
                <button
                  aria-pressed={
                    cursor.kind === "variation" && cursor.lineId === branch.id
                  }
                  onClick={() =>
                    jump(target({ student: true, count: shared + 1 }))
                  }
                >
                  Your line
                </button>
              )}
            </div>
            <button onClick={advance}>
              {index === 2 ? "Finish" : "Next"} →
            </button>
          </div>
        )}
      />
    </main>
  );
}

export function Comparison({
  index,
  line,
  open,
  ply,
}: {
  index: number;
  line: string[];
  open: (focus: Focus) => void;
  ply?: number;
}) {
  const main = practiceLesson.scenes[index].line;
  const shared = sharedMoves(index, line);
  const same = shared === main.length;
  const original = index === 0 && !same ? [...main, "Bb1"] : main;
  return (
    <div className="linePair">
      {(same ? [false] : [true, false]).map((student) => (
        <div key={String(student)} data-student={student}>
          <span>{student ? "Your line" : same ? "Both" : "Philidor"}</span>
          {(student ? line : original).map((san, i) => (
            <button
              key={i}
              data-split={(!same && i === shared) || undefined}
              aria-current={
                (student
                  ? ply === undefined && i === line.length - 1
                  : ply === i + 1 ||
                    (same && ply === undefined && i === line.length - 1)) ||
                undefined
              }
              onClick={() => open({ student, count: i + 1 })}
            >
              {san}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
