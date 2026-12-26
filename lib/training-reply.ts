import { Chess } from "chess.js";
import type { Maia2PredictOptions } from "@/lib/maia2/maia2-browser-engine";

export type ReplyChoice = "install" | "stockfish" | "review" | "cancel";
export type ReplyProblem = "missing" | "maia-error" | "engine-error";
export type TrainingReply = {
  source: "historical" | "maia2" | "stockfish";
  uci: string;
} | { source: "review" | "cancel"; uci: null };

export async function chooseTrainingReply(options: {
  position: Maia2PredictOptions;
  historical: string | null;
  stockfishSelected: boolean;
  canReview: boolean;
  active: () => boolean;
  cached: () => Promise<boolean>;
  playMaia: () => Promise<string | null>;
  playStockfish: () => Promise<string | null>;
  ask: (problem: ReplyProblem) => Promise<ReplyChoice>;
}): Promise<TrainingReply> {
  const board = new Chess(options.position.fen);
  const legal = new Set(board.moves({ verbose: true }).map((move) => move.lan));
  if (options.historical && legal.has(options.historical)) {
    return { source: "historical", uci: options.historical };
  }
  let stockfish = options.stockfishSelected;
  let installed = false;
  while (options.active()) {
    let problem: ReplyProblem = stockfish ? "engine-error" : "maia-error";
    try {
      if (stockfish || installed || await options.cached()) {
        if (!options.active()) break;
        const uci = await (stockfish ? options.playStockfish() : options.playMaia());
        if (!options.active()) break;
        if (uci && legal.has(uci)) return { source: stockfish ? "stockfish" : "maia2", uci };
      } else {
        problem = "missing";
      }
    } catch {
      // The player chooses how to continue when either engine fails.
    }
    if (!options.active()) break;
    const choice = await options.ask(problem);
    if (choice === "cancel" || (choice === "review" && options.canReview)) {
      return { source: choice, uci: null };
    }
    installed = choice === "install";
    stockfish = choice === "stockfish";
  }
  return { source: "cancel", uci: null };
}
