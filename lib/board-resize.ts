import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";

const BOARD_RESIZE_STORAGE_KEY = "yourline.board.resize.max-width.v1";
const ANALYSIS_SIZE_KEY = "yourline.analysis.resize.width.v1";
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
  const viewportLimited = Math.floor(
    window.innerHeight * BOARD_RESIZE_VIEWPORT_RATIO,
  );
  return Math.max(
    BOARD_RESIZE_MIN_PX,
    Math.min(BOARD_RESIZE_MAX_PX, viewportLimited),
  );
}

function clampBoardSizePx(value: number): number {
  const max = resolveViewportBoundedMaxPx();
  return Math.max(BOARD_RESIZE_MIN_PX, Math.min(max, Math.round(value)));
}

function readStoredBoardSizePx(workspace: boolean): number | null {
  if (typeof window === "undefined") return null;
  const raw =
    (workspace ? window.localStorage.getItem(ANALYSIS_SIZE_KEY) : null) ??
    window.localStorage.getItem(BOARD_RESIZE_STORAGE_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return workspace
    ? Math.max(BOARD_RESIZE_MIN_PX, parsed)
    : clampBoardSizePx(parsed);
}

function writeStoredBoardSizePx(value: number | null): void {
  if (typeof window === "undefined") return;
  if (value === null) {
    window.localStorage.removeItem(BOARD_RESIZE_STORAGE_KEY);
    window.localStorage.removeItem(ANALYSIS_SIZE_KEY);
    return;
  }
  window.localStorage.setItem(
    BOARD_RESIZE_STORAGE_KEY,
    String(clampBoardSizePx(value)),
  );
}

export function resetBoardResizePreference(): void {
  if (typeof window === "undefined") return;
  writeStoredBoardSizePx(null);
  window.dispatchEvent(new Event(BOARD_RESIZE_RESET_EVENT));
}

type UseBoardResizeOptions = {
  enabled: boolean;
  workspace?: boolean;
  boardElementRef: RefObject<HTMLElement | null>;
};

type UseBoardResizeResult = {
  boardShellStyle: CSSProperties | undefined;
  showResizeHandle: boolean;
  isResizing: boolean;
  onResizeHandlePointerDown: (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => void;
};

export function useBoardResize({
  enabled,
  workspace = false,
  boardElementRef,
}: UseBoardResizeOptions): UseBoardResizeResult {
  const [customBoardSizePx, setCustomBoardSizePx] = useState<number | null>(
    null,
  );
  const [isResizing, setIsResizing] = useState(false);
  const dragRef = useRef<DragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const syncStoredSize = () => {
      setCustomBoardSizePx(readStoredBoardSizePx(workspace));
    };
    syncStoredSize();
    window.addEventListener(BOARD_RESIZE_RESET_EVENT, syncStoredSize);
    window.addEventListener("storage", syncStoredSize);
    return () => {
      window.removeEventListener(BOARD_RESIZE_RESET_EVENT, syncStoredSize);
      window.removeEventListener("storage", syncStoredSize);
    };
  }, [workspace]);

  useEffect(() => {
    // The analysis grid clamps in CSS so a temporary viewport change preserves the preferred width.
    if (workspace) return;
    const handleViewportResize = () => {
      setCustomBoardSizePx((prev) =>
        prev === null ? prev : clampBoardSizePx(prev),
      );
    };
    window.addEventListener("resize", handleViewportResize);
    return () => window.removeEventListener("resize", handleViewportResize);
  }, [workspace]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const boardShellStyle = useMemo<CSSProperties | undefined>(() => {
    if (!enabled || customBoardSizePx === null) return undefined;
    return {
      maxWidth: `${workspace ? customBoardSizePx : clampBoardSizePx(customBoardSizePx)}px`,
    };
  }, [customBoardSizePx, enabled, workspace]);

  const onResizeHandlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!enabled) return;
      event.preventDefault();

      dragCleanupRef.current?.();

      const measuredWidth =
        boardElementRef.current?.getBoundingClientRect().width ?? null;
      const fallbackSize = measuredWidth ?? resolveViewportBoundedMaxPx();
      const startSize = workspace
        ? fallbackSize
        : clampBoardSizePx(customBoardSizePx ?? fallbackSize);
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
        if (workspace) {
          const width = Math.max(
            BOARD_RESIZE_MIN_PX,
            Math.min(window.innerHeight, Math.round(nextSize)),
          );
          setCustomBoardSizePx(width);
          window.localStorage.setItem(ANALYSIS_SIZE_KEY, String(width));
          return;
        }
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
        const combinedDelta = workspace
          ? Math.abs(deltaY) >= Math.abs(deltaX)
            ? deltaY
            : deltaX
          : (deltaX + deltaY) / 2;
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

      window.addEventListener("pointermove", handlePointerMove, {
        passive: false,
      });
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
      dragCleanupRef.current = finishResize;
    },
    [boardElementRef, customBoardSizePx, enabled, workspace],
  );

  return {
    boardShellStyle,
    showResizeHandle: enabled,
    isResizing,
    onResizeHandlePointerDown,
  };
}
