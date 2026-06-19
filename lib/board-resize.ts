import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from "react";

const BOARD_RESIZE_STORAGE_KEY = "yourline.board.resize.max-width.v1";
const BOARD_RESIZE_RESET_EVENT = "yourline.board.resize.reset";
const BOARD_RESIZE_MIN_PX = 420;
const BOARD_RESIZE_MAX_PX = 920;
const BOARD_RESIZE_VIEWPORT_RATIO = 0.9;

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  startSize: number;
};

function resolveViewportBoundedMaxPx(): number {
  if (typeof window === "undefined") {
    return BOARD_RESIZE_MAX_PX;
  }
  const viewportLimited = Math.floor(window.innerHeight * BOARD_RESIZE_VIEWPORT_RATIO);
  return Math.max(BOARD_RESIZE_MIN_PX, Math.min(BOARD_RESIZE_MAX_PX, viewportLimited));
}

function clampBoardSizePx(value: number): number {
  const max = resolveViewportBoundedMaxPx();
  return Math.max(BOARD_RESIZE_MIN_PX, Math.min(max, Math.round(value)));
}

function readStoredBoardSizePx(): number | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(BOARD_RESIZE_STORAGE_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return clampBoardSizePx(parsed);
}

function writeStoredBoardSizePx(value: number | null): void {
  if (typeof window === "undefined") return;
  if (value === null) {
    window.localStorage.removeItem(BOARD_RESIZE_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(BOARD_RESIZE_STORAGE_KEY, String(clampBoardSizePx(value)));
}

export function resetBoardResizePreference(): void {
  if (typeof window === "undefined") return;
  writeStoredBoardSizePx(null);
  window.dispatchEvent(new Event(BOARD_RESIZE_RESET_EVENT));
}

type UseBoardResizeOptions = {
  enabled: boolean;
  boardElementRef: RefObject<HTMLElement | null>;
};

type UseBoardResizeResult = {
  boardShellStyle: CSSProperties | undefined;
  showResizeHandle: boolean;
  isResizing: boolean;
  onResizeHandlePointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
};

export function useBoardResize({
  enabled,
  boardElementRef,
}: UseBoardResizeOptions): UseBoardResizeResult {
  const [customBoardSizePx, setCustomBoardSizePx] = useState<number | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const dragRef = useRef<DragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setCustomBoardSizePx(readStoredBoardSizePx());
  }, []);

  useEffect(() => {
    const syncStoredSize = () => {
      setCustomBoardSizePx(readStoredBoardSizePx());
    };
    window.addEventListener(BOARD_RESIZE_RESET_EVENT, syncStoredSize);
    window.addEventListener("storage", syncStoredSize);
    return () => {
      window.removeEventListener(BOARD_RESIZE_RESET_EVENT, syncStoredSize);
      window.removeEventListener("storage", syncStoredSize);
    };
  }, []);

  useEffect(() => {
    const handleViewportResize = () => {
      setCustomBoardSizePx((prev) => (prev === null ? prev : clampBoardSizePx(prev)));
    };
    window.addEventListener("resize", handleViewportResize);
    return () => window.removeEventListener("resize", handleViewportResize);
  }, []);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const boardShellStyle = useMemo<CSSProperties | undefined>(() => {
    if (!enabled || customBoardSizePx === null) return undefined;
    return { maxWidth: `${clampBoardSizePx(customBoardSizePx)}px` };
  }, [customBoardSizePx, enabled]);

  const onResizeHandlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!enabled) return;
      event.preventDefault();

      dragCleanupRef.current?.();

      const measuredWidth = boardElementRef.current?.getBoundingClientRect().width ?? null;
      const fallbackSize = measuredWidth ?? resolveViewportBoundedMaxPx();
      const startSize = clampBoardSizePx(customBoardSizePx ?? fallbackSize);
      const startX = event.clientX;
      const startY = event.clientY;
      const pointerId = event.pointerId;
      const target = event.currentTarget;
      try {
        target.setPointerCapture(pointerId);
      } catch {
        // no-op
      }

      dragRef.current = {
        pointerId,
        startX,
        startY,
        startSize,
      };
      setIsResizing(true);

      const previousUserSelect = document.body.style.userSelect;
      const previousCursor = document.body.style.cursor;
      document.body.style.userSelect = "none";
      document.body.style.cursor = "nwse-resize";

      const commitSize = (nextSize: number) => {
        const clamped = clampBoardSizePx(nextSize);
        setCustomBoardSizePx(clamped);
        writeStoredBoardSizePx(clamped);
      };

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag || moveEvent.pointerId !== drag.pointerId) return;
        moveEvent.preventDefault();
        const deltaX = moveEvent.clientX - drag.startX;
        const deltaY = moveEvent.clientY - drag.startY;
        // Bottom-right handle: dragging to bottom-right should grow, top-left should shrink.
        const combinedDelta = (deltaX + deltaY) / 2;
        commitSize(drag.startSize + combinedDelta);
      };

      const finishResize = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
        dragRef.current = null;
        setIsResizing(false);
        document.body.style.userSelect = previousUserSelect;
        document.body.style.cursor = previousCursor;
        dragCleanupRef.current = null;
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag || upEvent.pointerId !== drag.pointerId) return;
        finishResize();
      };

      window.addEventListener("pointermove", handlePointerMove, { passive: false });
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
      dragCleanupRef.current = finishResize;
    },
    [boardElementRef, customBoardSizePx, enabled],
  );

  return {
    boardShellStyle,
    showResizeHandle: enabled,
    isResizing,
    onResizeHandlePointerDown,
  };
}
