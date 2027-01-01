"use client";
import { Award } from "lucide-react";
import { createPortal } from "react-dom";
import { useState } from "react";
import type { ChessgroundApi } from "@/components/chessboard/chessground-runtime";
import { lessonStudies, type Study } from "@/lib/course/analysis";
import { practiceLesson, sharedMoves } from "@/lib/course/philidor-practice";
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

type Focus = { student: boolean; count: number };

export function PracticeReview({
  index,
  studies,
  line,
  ground,
  controls,
  meter,
  muted,
  complete,
  advance,
}: {
  index: number;
  line: string[];
  studies: Map<number, Study>;
  ground: React.RefObject<ChessgroundApi | null>;
  controls: React.RefObject<HTMLDivElement | null>;
  meter: React.RefObject<HTMLDivElement | null>;
  muted: boolean;
  complete: boolean;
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
    const saved = studies.get(index);
    if (saved) return saved;
    const [offset, note] = notes[index];
    return {
      ...study,
      annotations: {
        ...study.annotations,
        [analysisBoardMainAnnotationKey(start + offset)]: note,
      },
      cursor: target({ student: true, count: line.length }),
    };
  });
  return (
    <div className="practiceAnalysis">
      <Analysis
        embeddedGround={ground}
        meter={meter}
        muted={muted}
        initial={initial}
        retain={(snapshot) => {
          studies.set(index, snapshot);
        }}
        lessonPly={start}
        lessonEnd={start + line.length}
        reviewHeader={(cursor, jump) => (
          <div className="practiceBar">
            {complete ? (
              <span className="practiceAward">
                <Award size={17} /> Philidor · 3/3
              </span>
            ) : (
              <span>Analysis</span>
            )}
            {controls.current &&
              createPortal(
                <div className="studyBar">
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
                          cursor.kind === "variation" &&
                          cursor.lineId === branch.id
                        }
                        onClick={() =>
                          jump(target({ student: true, count: shared + 1 }))
                        }
                      >
                        Your line
                      </button>
                    )}
                  </div>
                </div>,
                controls.current,
              )}
            <button className="practiceNext" onClick={advance}>
              {index === 2 && complete ? "Finish" : "Next"} →
            </button>
          </div>
        )}
      />
    </div>
  );
}
