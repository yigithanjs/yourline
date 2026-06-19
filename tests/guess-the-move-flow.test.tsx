import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TraditionalGtmClient } from "@/components/train/traditional-gtm-client";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
  usePathname: () => "/train/guess-the-move",
}));

vi.mock("@/lib/training-path-progress", () => ({
  readTrainingPathProgress: () => ({
    lessons: {
      "lesson-1": {
        lessonId: "lesson-1",
        attempts: 1,
        bestAccuracy: 90,
        lastAccuracy: 90,
        bestStars: 3,
        updatedAt: 1234567,
      },
    },
  }),
}));

vi.mock("@/lib/stockfish-singleton", () => ({
  getGlobalStockfishManager: () => ({
    getWorker: () => ({
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      postMessage: vi.fn(),
    }),
  }),
  releaseGlobalStockfishManager: vi.fn(),
}));

vi.mock("@/lib/analysis-board-storage", () => ({
  saveAnalysisSnapshot: vi.fn().mockResolvedValue(undefined),
}));

const SAMPLE_GAMES_PAYLOAD = {
  lesson: {
    id: "lesson-1",
    title: "Lesson 1",
    unitId: "unit-1",
    unitTitle: "Unit 1",
  },
  games: [
    {
      id: "gtm:game123",
      sourcePositionId: "pos1",
      gameHash: "game123",
      pgn: "1. e4 e5 *",
      headers: { White: "Alice", Black: "Bob", Result: "*" },
      rootFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      startsFromFen: false,
      targetSide: "white",
      targetPlayerName: "Alice",
      opponentName: "Bob",
      event: "Casual Game",
      year: 2024,
      result: "*",
      moveCount: 2,
      moves: [
        {
          ply: 0,
          moveNumber: 1,
          side: "white",
          san: "e4",
          uci: "e2e4",
          beforeFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          afterFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        },
        {
          ply: 1,
          moveNumber: 1,
          side: "black",
          san: "e5",
          uci: "e7e5",
          beforeFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
          afterFen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
        },
      ],
      targetMoves: [
        {
          ply: 0,
          moveNumber: 1,
          side: "white",
          san: "e4",
          uci: "e2e4",
          beforeFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          afterFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        },
      ],
    },
  ],
};

describe("TraditionalGtmClient flows", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(SAMPLE_GAMES_PAYLOAD),
      })
    );
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    vi.unstubAllGlobals();
  });

  it("renders guess the move selector correctly", async () => {
    await act(async () => {
      root.render(<TraditionalGtmClient />);
    });

    expect(host.textContent).toContain("Traditional Guess The Move");
    expect(host.textContent).toContain("Choose mode");
    expect(host.textContent).toContain("Training Mode");
    expect(host.textContent).toContain("Exact Mode");
    expect(host.textContent).toContain("Mastery Path games");
    
    const startButton = host.querySelector("button[disabled]");
    expect(startButton).toBeNull(); // Should be enabled as a lesson is selected by default
  });

  it("triggers startSession and mounts TraditionalGtmSession", async () => {
    await act(async () => {
      root.render(<TraditionalGtmClient />);
    });

    const startButton = host.querySelectorAll("button");
    // Find the session start button
    let startBtn: HTMLButtonElement | null = null;
    startButton.forEach((btn) => {
      if (btn.textContent === "Start guessing") startBtn = btn;
    });

    expect(startBtn).not.toBeNull();

    await act(async () => {
      startBtn?.click();
    });

    // Verify it transitioned to GTM play session
    expect(host.textContent).toContain("Alice");
    expect(host.textContent).toContain("Bob");
    expect(host.textContent).toContain("1?");
  });

  it("triggers startSession and mounts a black-side game GTM session", async () => {
    const blackPayload = {
      ...SAMPLE_GAMES_PAYLOAD,
      games: [
        {
          ...SAMPLE_GAMES_PAYLOAD.games[0],
          targetSide: "black",
          targetPlayerName: "Bob",
          opponentName: "Alice",
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(blackPayload),
      })
    );

    await act(async () => {
      root.render(<TraditionalGtmClient />);
    });

    const startButton = host.querySelectorAll("button");
    let startBtn: HTMLButtonElement | null = null;
    startButton.forEach((btn) => {
      if (btn.textContent === "Start guessing") startBtn = btn;
    });

    expect(startBtn).not.toBeNull();

    await act(async () => {
      startBtn?.click();
    });

    expect(host.textContent).toContain("Alice");
    expect(host.textContent).toContain("Bob");
    expect(host.textContent).toContain("1e4?");
  });
});
