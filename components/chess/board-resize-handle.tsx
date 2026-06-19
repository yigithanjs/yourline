"use client";

import type { PointerEvent as ReactPointerEvent } from "react";

type BoardResizeHandleProps = {
  visible: boolean;
  dragging: boolean;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
};

export function BoardResizeHandle({
  visible,
  dragging,
  onPointerDown,
}: BoardResizeHandleProps) {
  if (!visible) return null;

  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      className={`absolute bottom-0 right-0 z-20 hidden md:inline-flex h-9 w-9 cursor-nwse-resize items-center justify-center rounded-md transition select-none touch-none ${
        dragging
          ? "text-emerald-200"
          : "text-white/70 hover:text-white"
      }`}
      title="Resize board diagonally from the bottom-right corner."
      aria-label="Resize board diagonally. Drag bottom-right to make it larger and top-left to make it smaller."
    >
      <span aria-hidden className="relative h-4 w-4">
        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-[2px] border-b-2 border-r-2 border-current opacity-90" />
        <span className="absolute bottom-[3px] right-[3px] h-2 w-2 rounded-[2px] border-b-2 border-r-2 border-current opacity-55" />
      </span>
    </button>
  );
}
