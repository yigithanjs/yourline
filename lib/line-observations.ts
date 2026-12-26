import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";

const names: Record<PieceSymbol, string> = {
  p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king",
};

// Describe changes in geometry only. An attack need not be a safe capture.
function observation(before: Chess, after: Chess, move: Move): string | null {
  const opponent = after.turn();
  const targets = after.board().flat().filter(piece =>
    piece && ["k", "q", "r"].includes(piece.type),
  );
  for (const target of targets) {
    if (!target || target.color !== move.color || target.square === move.to) continue;
    for (const from of before.attackers(target.square, opponent)) {
      const slider = before.get(from);
      if (!slider || !["b", "q", "r"].includes(slider.type) || from === move.to) continue;
      if (!after.attackers(move.to, opponent).includes(from) ||
          after.attackers(target.square, opponent).includes(from)) continue;
      const line = from[0] === target.square[0] ? "file" :
        from[1] === target.square[1] ? "rank" : "diagonal";
      return `${move.san} blocks the ${line} between the ${names[slider.type]} on ${from} and the ${names[target.type]} on ${target.square}.`;
    }
  }

  const attacks: string[] = [];
  for (const target of targets) {
    if (!target || target.color === move.color) continue;
    const attackers = after.attackers(target.square, move.color);
    if (attackers.includes(move.to)) attacks.push(`${names[target.type]} on ${target.square}`);
    for (const from of attackers) {
      const slider = after.get(from);
      if (from === move.to || !slider || !["b", "q", "r"].includes(slider.type)) continue;
      if (before.attackers(target.square, move.color).includes(from)) continue;
      return `Moving off ${move.from} opens a line from the ${names[slider.type]} on ${from} to the ${names[target.type]} on ${target.square}.`;
    }
  }
  return attacks.length >= 2
    ? `From ${move.to}, the ${names[move.piece]} attacks both the ${attacks[0]} and the ${attacks[1]}.`
    : null;
}

// Keep the reveal short. Existing annotations take priority over generated notes.
export function firstLineObservation(fen: string, moves: readonly { uci?: string | null }[]) {
  try {
    const board = new Chess(fen);
    for (const [index, entry] of moves.entries()) {
      const uci = entry.uci?.trim().toLowerCase();
      if (!uci || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
      const move = board.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] });
      // Only annotate the side the player is studying. Castling moves two pieces.
      if (index % 2 || move.isKingsideCastle() || move.isQueensideCastle() || move.isPromotion()) continue;
      const text = observation(new Chess(move.before), board, move);
      if (text) return { index, text };
    }
  } catch {
    // An incomplete import should never prevent a player from reviewing the game.
  }
  return null;
}
