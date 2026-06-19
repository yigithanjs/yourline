import { describe, expect, it, vi } from "vitest";

import { createVariantSessionRuntime } from "@/lib/variants/variant-session-runtime";
import type {
  VariantAnalysisEngine,
  VariantRulesSession,
} from "@/lib/variants/variant-runtime-types";

function rulesSession(dispose = vi.fn()): VariantRulesSession {
  return {
    applyMove: () => true,
    dispose,
    fen: () => "fen",
    isGameOver: () => false,
    legalDrops: () => ({ pawn: [], knight: [], bishop: [], rook: [], queen: [] }),
    legalMoves: () => [],
    pockets: () => ({
      black: { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 },
      white: { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 },
    }),
    result: () => "*",
    sanForMove: () => null,
    sideToMove: () => "white",
  };
}

describe("shared variant session runtime", () => {
  it("owns one active rules session and disposes replacements", async () => {
    const firstDispose = vi.fn();
    const secondDispose = vi.fn();
    const sessions = [rulesSession(firstDispose), rulesSession(secondDispose)];
    const runtime = createVariantSessionRuntime("crazyhouse", {
      createRulesSession: vi.fn(async () => sessions.shift() ?? rulesSession()),
    });

    runtime.activateRules(await runtime.createRules("first"));
    runtime.activateRules(await runtime.createRules("second"));

    expect(firstDispose).toHaveBeenCalledOnce();
    expect(runtime.rules()?.fen()).toBe("fen");
    runtime.dispose();
    expect(secondDispose).toHaveBeenCalledOnce();
  });

  it("initializes the requested Fairy engine and safely falls back on analysis failure", async () => {
    const dispose = vi.fn();
    const analyze = vi
      .fn<VariantAnalysisEngine["analyze"]>()
      .mockResolvedValueOnce({ bestMoveUci: "N@f7", depthReached: 6, mateIn: null, scoreCp: 20 })
      .mockRejectedValueOnce(new Error("failed"));
    const createAnalysisEngine = vi.fn(async () => ({ analyze, dispose }));
    const runtime = createVariantSessionRuntime("crazyhouse", { createAnalysisEngine });

    expect(await runtime.analyzeSafely("before-engine")).toMatchObject({ bestMoveUci: "N@f7" });
    expect(createAnalysisEngine).toHaveBeenCalledWith("crazyhouse");
    expect(await runtime.analyzeSafely("position")).toEqual({
      bestMoveUci: null,
      depthReached: 0,
      mateIn: null,
      scoreCp: null,
    });
    runtime.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it("forwards visible analysis progress callbacks to the Fairy engine", async () => {
    const onProgress = vi.fn();
    const analyze = vi.fn<VariantAnalysisEngine["analyze"]>(async (_fen, options) => {
      options?.onProgress?.({
        bestMoveUci: "N@f7",
        depthReached: 5,
        mateIn: null,
        scoreCp: 42,
      });
      return { bestMoveUci: "N@f7", depthReached: 10, mateIn: null, scoreCp: 55 };
    });
    const runtime = createVariantSessionRuntime("crazyhouse", {
      createAnalysisEngine: vi.fn(async () => ({ analyze, dispose: vi.fn() })),
    });

    await runtime.analyzeSafely("position", { depth: 10, onProgress });

    expect(onProgress).toHaveBeenCalledWith({
      bestMoveUci: "N@f7",
      depthReached: 5,
      mateIn: null,
      scoreCp: 42,
    });
  });

  it("shares one initialization promise across early analysis requests", async () => {
    let resolveEngine!: (engine: VariantAnalysisEngine) => void;
    const analyze = vi.fn(async () => ({
      bestMoveUci: "e2e4",
      depthReached: 6,
      mateIn: null,
      scoreCp: 10,
    }));
    const createAnalysisEngine = vi.fn(
      () =>
        new Promise<VariantAnalysisEngine>((resolve) => {
          resolveEngine = resolve;
        }),
    );
    const runtime = createVariantSessionRuntime("atomic", { createAnalysisEngine });

    const first = runtime.analyzeSafely("first");
    const second = runtime.analyzeSafely("second");
    expect(createAnalysisEngine).toHaveBeenCalledOnce();

    resolveEngine({ analyze, dispose: vi.fn() });
    await expect(first).resolves.toMatchObject({ bestMoveUci: "e2e4" });
    await expect(second).resolves.toMatchObject({ bestMoveUci: "e2e4" });
    expect(analyze).toHaveBeenCalledTimes(2);
  });

  it("restarts safely after a React Strict Mode style setup cleanup cycle", async () => {
    const firstDispose = vi.fn();
    const secondDispose = vi.fn();
    const engines = [
      { analyze: vi.fn(), dispose: firstDispose },
      { analyze: vi.fn(), dispose: secondDispose },
    ] as VariantAnalysisEngine[];
    const runtime = createVariantSessionRuntime("atomic", {
      createAnalysisEngine: vi.fn(async () => engines.shift() as VariantAnalysisEngine),
    });

    const firstInitialization = runtime.initializeEngine();
    runtime.dispose();
    await runtime.initializeEngine();
    await firstInitialization;

    expect(firstDispose).toHaveBeenCalledOnce();
    expect(runtime.hasEngine()).toBe(true);
    runtime.dispose();
    expect(secondDispose).toHaveBeenCalledOnce();
  });
});
