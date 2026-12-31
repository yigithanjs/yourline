import { act } from "react";
import { createRoot } from "react-dom/client";
import { Chess } from "chess.js";
import { expect, it, vi } from "vitest";
import { MoveBadge } from "@/components/course/move-badge";

const { analyze } = vi.hoisted(() => ({ analyze: vi.fn() }));
vi.mock("@/lib/quick-play-stockfish", () => ({
  useQuickPlayStockfish: () => ({ analyze }),
}));

it.each([true, false])(
  "plays one delayed verdict after the piece sound with a slow engine, match=%s",
  async (matched) => {
    vi.useFakeTimers();
    const host = document.createElement("div");
    const root = createRoot(host);
    const played = new Chess().move("e4");
    const hit = vi.fn();
    let finish!: () => void;
    analyze.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ ownerMatched: true, bestMoveUci: "e2e4" });
        }),
    );
    try {
      await act(async () =>
        root.render(
          <MoveBadge
            played={played}
            before={played.before}
            side="white"
            matched={matched}
            onBadge={hit}
          />,
        ),
      );
      expect(hit).not.toHaveBeenCalled();
      await act(async () => vi.advanceTimersByTimeAsync(70));
      expect(hit).not.toHaveBeenCalled();
      await act(async () => finish());
      expect(
        host
          .querySelector("span")
          ?.classList.contains(matched ? "master" : "best"),
      ).toBe(true);
      await act(async () => vi.advanceTimersByTimeAsync(200));
      expect(hit).toHaveBeenCalledWith(matched ? "master" : "best");
      expect(hit).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => root.unmount());
      vi.useRealTimers();
    }
  },
);

it("follows only the legal first three plies of a verified blunder", async () => {
  const root = createRoot(document.createElement("div"));
  const played = new Chess().move("f3");
  const react = vi.fn();
  analyze
    .mockResolvedValueOnce({
      ownerMatched: true,
      bestMoveUci: "e2e4",
      scoreCp: 40,
    })
    .mockResolvedValueOnce({
      ownerMatched: true,
      bestMoveUci: "e7e5",
      scoreCp: -400,
      multiPv: [{ pvUci: ["e7e5", "g2g4", "d8h4", "a2a3"] }],
    });
  try {
    await act(async () =>
      root.render(
        <MoveBadge
          played={played}
          before={played.before}
          side="white"
          matched={false}
          onBadge={vi.fn()}
          onBlunder={react}
        />,
      ),
    );
    expect(react).toHaveBeenCalledWith(["e5", "g4", "Qh4#"]);
  } finally {
    await act(async () => root.unmount());
  }
});
