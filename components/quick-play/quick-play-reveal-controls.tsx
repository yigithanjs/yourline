"use client";

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

type QuickPlayRevealControlsProps = {
  mobile?: boolean;
  onFirst: () => void;
  canFirst: boolean;
  firstText: string;
  onPrev: () => void;
  canPrev: boolean;
  prevText: string;
  onNext: () => void;
  canNext: boolean;
  nextText: string;
  onLast: () => void;
  canLast: boolean;
  lastText: string;
  onNextPosition: () => void;
  nextPuzzleText: string;
};

type RevealControlButtonProps = {
  mobile: boolean;
  onClick: () => void;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
};

function RevealControlButton(props: RevealControlButtonProps) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      aria-label={props.label}
      title={props.label}
      className={`flex items-center justify-center rounded-md border border-white/15 bg-white/[0.03] text-white/85 hover:bg-white/[0.07] disabled:cursor-default disabled:opacity-45 ${
        props.mobile ? "h-10 w-10" : "h-9 w-9"
      }`}
    >
      {props.children}
    </button>
  );
}

export function QuickPlayRevealControls(props: QuickPlayRevealControlsProps) {
  if (props.mobile) {
    return (
      <>
        <div className="fixed bottom-3 left-1/2 z-40 -translate-x-1/2 xl:hidden">
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-club-panel/95 px-2 py-2 shadow-lg backdrop-blur">
            <RevealControlButton
              mobile
              onClick={props.onFirst}
              disabled={!props.canFirst}
              label={props.firstText}
            >
              <ChevronsLeft className="h-4 w-4" />
            </RevealControlButton>
            <RevealControlButton
              mobile
              onClick={props.onPrev}
              disabled={!props.canPrev}
              label={props.prevText}
            >
              <ChevronLeft className="h-4 w-4" />
            </RevealControlButton>
            <RevealControlButton
              mobile
              onClick={props.onNext}
              disabled={!props.canNext}
              label={props.nextText}
            >
              <ChevronRight className="h-4 w-4" />
            </RevealControlButton>
            <RevealControlButton
              mobile
              onClick={props.onLast}
              disabled={!props.canLast}
              label={props.lastText}
            >
              <ChevronsRight className="h-4 w-4" />
            </RevealControlButton>
          </div>
        </div>
        <button
          type="button"
          onClick={props.onNextPosition}
          className="fixed bottom-3 right-3 z-40 rounded-lg border border-white/15 bg-club-panel/95 px-4 py-3 text-sm font-medium text-white shadow-lg backdrop-blur transition-colors hover:bg-white/[0.04] xl:hidden"
        >
          {props.nextPuzzleText}
        </button>
      </>
    );
  }

  return (
    <div className="mt-6 flex items-center justify-between">
      <div className="hidden items-center gap-2 xl:flex">
        <RevealControlButton
          mobile={false}
          onClick={props.onFirst}
          disabled={!props.canFirst}
          label={props.firstText}
        >
          <ChevronsLeft className="h-4 w-4" />
        </RevealControlButton>
        <RevealControlButton
          mobile={false}
          onClick={props.onPrev}
          disabled={!props.canPrev}
          label={props.prevText}
        >
          <ChevronLeft className="h-4 w-4" />
        </RevealControlButton>
        <RevealControlButton
          mobile={false}
          onClick={props.onNext}
          disabled={!props.canNext}
          label={props.nextText}
        >
          <ChevronRight className="h-4 w-4" />
        </RevealControlButton>
        <RevealControlButton
          mobile={false}
          onClick={props.onLast}
          disabled={!props.canLast}
          label={props.lastText}
        >
          <ChevronsRight className="h-4 w-4" />
        </RevealControlButton>
      </div>
      <button
        type="button"
        onClick={props.onNextPosition}
        className="rounded-md border border-white/15 bg-transparent px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-white/[0.04]"
      >
        {props.nextPuzzleText}
      </button>
    </div>
  );
}
