"use client";

import { useEffect } from "react";

import { createFairyStockfishAnalysisEngine } from "@/lib/variants/fairy-stockfish-runtime";
import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";

export function useFairyStockfishPreload(variant: SupportedVariant, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let dispose: (() => void) | null = null;
    let cancelled = false;
    void createFairyStockfishAnalysisEngine(variant)
      .then((engine) => {
        if (cancelled) engine.dispose();
        else dispose = engine.dispose;
      })
      .catch(() => {
        // The active session reports startup failures if the user starts it.
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [enabled, variant]);
}
