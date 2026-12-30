"use client";

import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
} from "react";

import { BoardResizeHandle } from "@/components/chess/board-resize-handle";
import { chessBoardLayout } from "@/lib/chess-board-layout";

type QuickPlayEphemeralNotice = {
  text: string;
  tone: "info" | "success";
} | null;

type QuickPlayBoardStageProps = {
  boardShellRef: RefObject<HTMLDivElement | null>;
  boardRef: RefObject<HTMLDivElement | null>;
  boardAccessory?: ReactNode;
  mobileBoardAccessory?: ReactNode;
  mobileBoardAccessoryAfter?: ReactNode;
  revealBranchMode: boolean;
  ephemeralNotice: QuickPlayEphemeralNotice;
  boardShellStyle?: CSSProperties;
  revealMode: boolean;
  analysisEnabled: boolean;
  analysisBarValue: number;
  checkmateEvalBarWhitePercent: number | null;
  targetLineShineActive: boolean;
  showResizeHandle: boolean;
  isResizing: boolean;
  onResizeHandlePointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
};

export function QuickPlayBoardStage(props: QuickPlayBoardStageProps) {
  return (
    <div
      ref={props.boardShellRef}
      data-quick-play-board-stage
      className={`${chessBoardLayout.boardCard} ${chessBoardLayout.mobileEdgeToEdgeBoardCard} relative overflow-hidden transition ${
        "!bg-club-panel"
      } ${
        props.revealBranchMode ? "brightness-75" : ""
      }`}
    >
      {props.mobileBoardAccessory}
      {props.ephemeralNotice && (
        <div className="pointer-events-none fixed left-1/2 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[90] w-[92vw] max-w-sm -translate-x-1/2 px-2 sm:bottom-auto sm:top-16 sm:max-w-xl">
          <div
            className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-bold tracking-[0.01em] shadow-2xl backdrop-blur-md sm:px-4 sm:py-3.5 sm:text-base ${
              props.ephemeralNotice.tone === "success"
                ? "border-club-100/90 bg-club-500/95 text-white ring-4 ring-club-200/40"
                : "border-white/70 bg-zinc-900/90 text-white ring-4 ring-white/25"
            }`}
          >
            <span className="text-center">{props.ephemeralNotice.text}</span>
          </div>
        </div>
      )}
      <div
        className={`${chessBoardLayout.boardShell} flex w-full items-stretch justify-center gap-1`}
        style={props.boardShellStyle}
      >
        {props.boardAccessory}
        {props.revealMode && (
          <div
            className={`relative hidden w-6 rounded-sm border border-white/10 bg-club-panel p-[2px] transition-opacity md:flex ${
              props.analysisEnabled ? "opacity-100" : "opacity-0"
            }`}
          >
            <div
              className="absolute left-[2px] right-[2px] z-[1] rounded-sm bg-white/80 transition-[height] duration-200 ease-out"
              style={{ height: `${props.analysisBarValue}%`, bottom: 2 }}
            />
            {props.checkmateEvalBarWhitePercent === null && (
              <div className="absolute left-[2px] right-[2px] top-1/2 z-[2] h-[2px] bg-red-500" />
            )}
          </div>
        )}
        <div className="relative aspect-square w-full self-start overflow-hidden rounded-md border border-white/10 bg-[#111111]">
          <div ref={props.boardRef} className="h-full w-full" />
          {props.targetLineShineActive && (
            <div className="pointer-events-none absolute inset-0 z-20">
              <div className="quickplay-target-line-shine" />
            </div>
          )}
        </div>
      </div>
      {props.mobileBoardAccessoryAfter}
      <BoardResizeHandle
        visible={props.showResizeHandle}
        dragging={props.isResizing}
        onPointerDown={props.onResizeHandlePointerDown}
      />
    </div>
  );
}
