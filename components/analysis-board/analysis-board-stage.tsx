"use client";

import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";

import { BoardResizeHandle } from "@/components/chess/board-resize-handle";
import { chessBoardLayout } from "@/lib/chess-board-layout";

type AnalysisBoardStageProps = {
  boardCardRef: RefObject<HTMLDivElement | null>;
  boardShellRef: RefObject<HTMLDivElement | null>;
  boardRef: RefObject<HTMLDivElement | null>;
  boardShellStyle: CSSProperties | undefined;
  engineEnabled: boolean;
  evalBarWhitePercent: number;
  checkmateEvalBarWhitePercent: number | null;
  showResizeHandle: boolean;
  isResizing: boolean;
  onResizePointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
};

export function AnalysisBoardStage({
  boardCardRef,
  boardShellRef,
  boardRef,
  boardShellStyle,
  engineEnabled,
  evalBarWhitePercent,
  checkmateEvalBarWhitePercent,
  showResizeHandle,
  isResizing,
  onResizePointerDown,
}: AnalysisBoardStageProps) {
  return (
    <div
      ref={boardCardRef}
      className={`${chessBoardLayout.boardCard} ${chessBoardLayout.mobileEdgeToEdgeBoardCard} relative`}
    >
      <div
        ref={boardShellRef}
        className={`${chessBoardLayout.boardShell} flex w-full items-stretch justify-center gap-1`}
        style={boardShellStyle}
      >
        <div
          className={`relative hidden w-6 rounded-sm border border-white/10 bg-club-panel p-[2px] transition-opacity md:flex ${
            engineEnabled ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className="absolute left-[2px] right-[2px] z-[1] rounded-sm bg-white/80 transition-[height] duration-200 ease-out"
            style={{ height: `${evalBarWhitePercent}%`, bottom: 2 }}
          />
          {checkmateEvalBarWhitePercent === null && (
            <div className="absolute left-[2px] right-[2px] top-1/2 z-[2] h-[2px] bg-red-500" />
          )}
        </div>
        <div className="aspect-square w-full overflow-hidden rounded-md border border-white/10 bg-club-panel">
          <div ref={boardRef} className="h-full w-full" />
        </div>
      </div>
      <BoardResizeHandle
        visible={showResizeHandle}
        dragging={isResizing}
        onPointerDown={onResizePointerDown}
      />
    </div>
  );
}
