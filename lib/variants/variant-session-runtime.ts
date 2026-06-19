import { createFairyStockfishAnalysisEngine } from "@/lib/variants/fairy-stockfish-runtime";
import { createVariantRulesSession } from "@/lib/variants/ffish-runtime";
import type {
  SupportedVariant,
  VariantAnalysisEngine,
  VariantAnalysisOptions,
  VariantAnalysisResult,
  VariantRulesSession,
} from "@/lib/variants/variant-runtime-types";

const EMPTY_ANALYSIS_RESULT: VariantAnalysisResult = {
  bestMoveUci: null,
  depthReached: 0,
  mateIn: null,
  scoreCp: null,
};

type VariantSessionRuntimeDependencies = {
  createAnalysisEngine?: (variant: SupportedVariant) => Promise<VariantAnalysisEngine>;
  createRulesSession?: (params: {
    fen: string;
    variant: SupportedVariant;
  }) => Promise<VariantRulesSession>;
};

export type VariantSessionRuntime = {
  activateRules: (rules: VariantRulesSession) => void;
  analyzeSafely: (
    fen: string,
    options?: Omit<VariantAnalysisOptions, "signal"> & { signal?: AbortSignal },
  ) => Promise<VariantAnalysisResult>;
  createRules: (fen: string) => Promise<VariantRulesSession>;
  dispose: () => void;
  disposeRules: () => void;
  hasEngine: () => boolean;
  initializeEngine: () => Promise<void>;
  rules: () => VariantRulesSession | null;
};

export function createVariantSessionRuntime(
  variant: SupportedVariant,
  dependencies: VariantSessionRuntimeDependencies = {},
): VariantSessionRuntime {
  const createAnalysisEngine =
    dependencies.createAnalysisEngine ?? createFairyStockfishAnalysisEngine;
  const createRules = dependencies.createRulesSession ?? createVariantRulesSession;
  let abortController = new AbortController();
  let disposed = false;
  let lifecycleGeneration = 0;
  let engine: VariantAnalysisEngine | null = null;
  let initPromise: Promise<void> | null = null;
  let activeRules: VariantRulesSession | null = null;

  return {
    activateRules(rules) {
      if (disposed) {
        rules.dispose();
        return;
      }
      activeRules?.dispose();
      activeRules = rules;
    },
    async analyzeSafely(fen, options = {}) {
      try {
        await this.initializeEngine();
        if (!engine || disposed) return { ...EMPTY_ANALYSIS_RESULT };
        return await engine.analyze(fen, {
          ...options,
          signal: options.signal ?? abortController.signal,
        });
      } catch {
        return { ...EMPTY_ANALYSIS_RESULT };
      }
    },
    createRules(fen) {
      return createRules({ fen, variant });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      lifecycleGeneration += 1;
      abortController.abort();
      activeRules?.dispose();
      activeRules = null;
      engine?.dispose();
      engine = null;
      initPromise = null;
    },
    disposeRules() {
      activeRules?.dispose();
      activeRules = null;
    },
    hasEngine() {
      return engine !== null;
    },
    async initializeEngine() {
      if (engine) return;
      if (initPromise) return initPromise;
      if (disposed) {
        disposed = false;
        abortController = new AbortController();
      }
      const generation = lifecycleGeneration;
      const nextInitPromise = createAnalysisEngine(variant).then((nextEngine) => {
        if (disposed || generation !== lifecycleGeneration) {
          nextEngine.dispose();
          return;
        }
        engine = nextEngine;
      });
      initPromise = nextInitPromise;
      try {
        await nextInitPromise;
      } finally {
        if (initPromise === nextInitPromise) initPromise = null;
      }
    },
    rules() {
      return activeRules;
    },
  };
}
