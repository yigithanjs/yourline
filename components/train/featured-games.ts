import { Chess } from "chess.js";
import {
  parseGuessTheMovePgn,
  type GuessTheMoveCandidateGame,
} from "@/lib/guess-the-move";
import curriculum from "@/components/dashboard/journey/curriculum.json";

const players = curriculum.flatMap((e) => e.players);
export const featuredGames = ["morphy", "anderssen", "kasparov"].map((id) => {
  const p = players.find((p) => p.id === id);
  if (!p?.moves) throw new Error("Missing featured game for " + id);
  return {
    id,
    name: p.name,
    opponent: p.game.split(" · ")[1],
    year: p.year,
    moves: p.moves,
  };
});
export function featuredGame(
  p: (typeof featuredGames)[number],
): GuessTheMoveCandidateGame {
  const b = new Chess();
  b.header(
    "White",
    p.name,
    "Black",
    p.opponent,
    "Date",
    p.year + ".??.??",
    "Result",
    "1-0",
  );
  for (const san of p.moves.trim().split(/\s+/)) b.move(san);
  const pgn = b.pgn(),
    parsed = parseGuessTheMovePgn(pgn);
  return {
    ...parsed,
    id: "featured-" + p.id,
    sourcePositionId: "featured-" + p.id,
    pgn,
    targetSide: "white",
    targetPlayerName: p.name,
    opponentName: p.opponent,
    event: null,
    year: Number(p.year),
    result: "1-0",
    moveCount: parsed.moves.length,
    targetMoves: parsed.moves.filter((m) => m.side === "white"),
  };
}
