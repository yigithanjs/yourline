"use client";

import { useEffect, type RefObject } from "react";

import type { ChessgroundApi } from "@/components/chessboard/chessground-runtime";

type UseChessgroundLayoutSyncOptions = {
  boardRef: RefObject<HTMLElement | null>;
  cgRef: RefObject<ChessgroundApi | null>;
  enabled?: boolean;
};

const TRANSITION_SETTLE_DELAYS_MS = [50, 150, 320];
const SIDEBAR_LAYOUT_CHANGE_EVENT = "yourline.sidebar.layout-change";

export function useChessgroundLayoutSync({
  boardRef,
  cgRef,
  enabled = true,
}: UseChessgroundLayoutSyncOptions): void {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let rafId: number | null = null;
    const timeoutIds = new Set<number>();

    const redraw = () => {
      cgRef.current?.redrawAll();
    };

    const scheduleRedraw = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          redraw();
        });
      });
    };

    const scheduleTransitionSettle = () => {
      scheduleRedraw();
      for (const delay of TRANSITION_SETTLE_DELAYS_MS) {
        const timeoutId = window.setTimeout(() => {
          timeoutIds.delete(timeoutId);
          scheduleRedraw();
        }, delay);
        timeoutIds.add(timeoutId);
      }
    };

    const board = boardRef.current;
    const observer =
      board !== null && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleRedraw)
        : null;
    if (board !== null) {
      observer?.observe(board);
    }

    window.addEventListener("resize", scheduleRedraw);
    window.addEventListener("orientationchange", scheduleTransitionSettle);
    window.addEventListener(SIDEBAR_LAYOUT_CHANGE_EVENT, scheduleTransitionSettle);

    scheduleRedraw();

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", scheduleRedraw);
      window.removeEventListener("orientationchange", scheduleTransitionSettle);
      window.removeEventListener(SIDEBAR_LAYOUT_CHANGE_EVENT, scheduleTransitionSettle);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      for (const timeoutId of timeoutIds) {
        window.clearTimeout(timeoutId);
      }
      timeoutIds.clear();
    };
  }, [boardRef, cgRef, enabled]);
}
