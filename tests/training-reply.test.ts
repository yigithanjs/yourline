import { Chess } from "chess.js";
import { describe, expect, it, vi } from "vitest";
import { chooseTrainingReply, type ReplyChoice } from "@/lib/training-reply";
import { sampleMaia2Move } from "@/lib/maia2/maia2-sampling";

function setup() {
  return {
    position: { fen: new Chess().fen(), eloSelf: 1700, eloOppo: 1800 },
    historical: null as string | null,
    active: vi.fn(() => true),
    stockfishSelected: false, canReview: true,
    cached: vi.fn(async () => true),
    playMaia: vi.fn(async (): Promise<string | null> => "d2d4"),
    playStockfish: vi.fn(async (): Promise<string | null> => "e2e4"),
    ask: vi.fn(async (): Promise<ReplyChoice> => "review"),
  };
}

describe("training reply policy", () => {
  it("preserves the historical reply even after choosing an engine", async () => {
    const options = setup();
    const reply = await chooseTrainingReply({ ...options, historical: "g1f3", stockfishSelected: true });
    expect(reply).toEqual({ source: "historical", uci: "g1f3" });
    expect(options.cached).not.toHaveBeenCalled();
    expect(options.playStockfish).not.toHaveBeenCalled();
  });
  it("lets an uncached player proceed without downloading or facing Stockfish", async () => {
    const options = setup();
    options.cached.mockResolvedValue(false);
    expect((await chooseTrainingReply(options)).source).toBe("review");
    expect(options.ask).toHaveBeenCalledWith("missing");
    expect(options.playStockfish).not.toHaveBeenCalled();
    expect(options.playMaia).not.toHaveBeenCalled();
  });
  it("uses Maia after installation and rejects illegal historical moves", async () => {
    const options = setup();
    options.cached.mockResolvedValue(false);
    options.ask.mockResolvedValue("install");
    options.historical = "e2e6";
    expect(await chooseTrainingReply(options)).toEqual({ source: "maia2", uci: "d2d4" });
  });
  it("asks before switching on inference failure, then recovers from missing engine output", async () => {
    const options = setup();
    options.playMaia.mockRejectedValue(new Error("runtime"));
    options.playStockfish.mockResolvedValueOnce(null);
    options.ask.mockResolvedValue("stockfish");
    expect((await chooseTrainingReply(options)).source).toBe("stockfish");
    expect(options.ask.mock.calls).toEqual([["maia-error"], ["engine-error"]]);
  });
  it("cancels a pending selection when the position changes", async () => {
    const options = setup();
    options.cached.mockImplementation(async () => {
      options.active.mockReturnValue(false);
      return true;
    });
    expect((await chooseTrainingReply(options)).source).toBe("cancel");
    expect(options.playMaia).not.toHaveBeenCalled();
  });
  it("repeats the same seeded reply while allowing varied replies across positions", () => {
    const moves = ["e2e4", "d2d4", "c2c4", "a2a3"].map((uci) => ({ uci, probability: 0.25 }));
    const play = (seed: string) => sampleMaia2Move(moves, { sampling: "topK", topK: 3, temperature: 0.8, seed })?.uci;
    expect(play("game-2")).toBe(play("game-2"));
    const variety = new Set(Array.from({ length: 50 }, (_, i) => play("game-" + i)));
    expect(variety.size).toBe(3);
    expect(variety.has("a2a3")).toBe(false);
  });
});
