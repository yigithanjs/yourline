import { act } from "react";
import { createRoot } from "react-dom/client";
import { Chess } from "chess.js";
import { expect, it, vi } from "vitest";
import { MoveBadge } from "@/components/course/move-badge";

const { analyze } = vi.hoisted(() => ({ analyze: vi.fn() }));
vi.mock("@/lib/quick-play-stockfish", () => ({
  useQuickPlayStockfish: () => ({ analyze }),
}));

it.each([true, false])("acknowledges once with a slow engine, match=%s", async matched => {
  vi.useFakeTimers();
  const host = document.createElement("div");
  const root = createRoot(host);
  const played = new Chess().move("e4");
  const hit = vi.fn();
  let finish!: () => void;
  analyze.mockImplementation(() => new Promise(resolve => {
    finish = () => resolve({ ownerMatched: true, bestMoveUci: "e2e4" });
  }));
  try {
    await act(async () => root.render(
      <MoveBadge played={played} before={played.before} side="white" matched={matched} onBadge={hit} />,
    ));
    expect(hit).toHaveBeenCalledTimes(matched ? 1 : 0);
    await act(async () => vi.advanceTimersByTimeAsync(70));
    expect(hit).toHaveBeenCalledWith(matched ? "master" : null);
    await act(async () => finish());
    expect(host.querySelector("span")?.classList.contains(matched ? "master" : "best")).toBe(true);
    expect(hit).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
  }
});
