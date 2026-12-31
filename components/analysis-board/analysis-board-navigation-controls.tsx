"use client";

import {
  CornerLeftUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

export type AnalysisBoardNavigationLabels = {
  first: string;
  prev: string;
  next: string;
  last: string;
  flipBoard: string;
};

type AnalysisBoardNavigationControlsProps = {
  labels: AnalysisBoardNavigationLabels;
  canJumpFirst: boolean;
  canPrev: boolean;
  canNext: boolean;
  canJumpLast: boolean;
  onJumpFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onJumpLast: () => void;
  returnLabel?: string;
  onReturn?: () => void;
  onFlipBoard?: () => void;
};

const desktopButtonClass =
  "flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-transparent text-white/85 transition-colors hover:bg-white/[0.04] disabled:cursor-default disabled:opacity-45";
function NavigationButtons(props: AnalysisBoardNavigationControlsProps) {
  const buttonClass = desktopButtonClass;

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={props.onJumpFirst}
        disabled={!props.canJumpFirst}
        aria-label={props.labels.first}
        title={props.labels.first}
        className={buttonClass}
      >
        <ChevronsLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={props.onPrev}
        disabled={!props.canPrev}
        aria-label={props.labels.prev}
        title={props.labels.prev}
        className={buttonClass}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={props.onNext}
        disabled={!props.canNext}
        aria-label={props.labels.next}
        title={props.labels.next}
        className={buttonClass}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={props.onJumpLast}
        disabled={!props.canJumpLast}
        aria-label={props.labels.last}
        title={props.labels.last}
        className={buttonClass}
      >
        <ChevronsRight className="h-4 w-4" />
      </button>
    </div>
  );
}

export function AnalysisBoardNavigationControls(
  props: AnalysisBoardNavigationControlsProps,
) {
  return (
    <div className="deskNav mt-4 hidden items-center justify-between pt-2 xl:flex">
      <NavigationButtons {...props} />
      {props.onReturn && (
        <button
          type="button"
          className={desktopButtonClass}
          onClick={props.onReturn}
          title={props.returnLabel}
          aria-label={props.returnLabel}
        >
          <CornerLeftUp size={16} />
        </button>
      )}
      {props.onFlipBoard && (
        <button
          type="button"
          onClick={props.onFlipBoard}
          className="rounded-md border border-white/15 bg-transparent px-3 py-2 text-xs font-medium text-white/85 transition-colors hover:bg-white/[0.04] hover:text-white"
        >
          {props.labels.flipBoard}
        </button>
      )}
    </div>
  );
}
