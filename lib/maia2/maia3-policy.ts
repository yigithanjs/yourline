import { Chess } from "chess.js";

const pieces = "PNBRQKpnbrqk";
const square = (name: string) =>
  (Number(name[1]) - 1) * 8 + name.charCodeAt(0) - 97;

// Every frame has its own side-to-move perspective. Never mirror the files.
export function maia3Index(uci: string, black: boolean) {
  const from = square(uci) ^ (black ? 56 : 0),
    to = square(uci.slice(2)) ^ (black ? 56 : 0);
  return uci.length === 5
    ? 4096 + ((from % 8) * 8 + (to % 8)) * 4 + "qrbn".indexOf(uci[4])
    : from * 64 + to;
}
export function maia3Tokens(fen: string, previous: readonly string[] = []) {
  const frames = [...previous.slice(-7), fen];
  const tokens = new Float32Array(64 * 96);
  for (let slot = 0; slot < 8; slot++) {
    const [placement, turn] =
      frames[Math.max(0, frames.length - 8 + slot)].split(" ");
    let index = 0;
    for (const c of placement) {
      if (c === "/") continue;
      if (/[1-8]/.test(c)) {
        index += Number(c);
        continue;
      }
      const channel = pieces.indexOf(c);
      if (channel < 0 || index >= 64) throw Error("Invalid Maia position");
      const sq = turn === "b" ? index : index ^ 56;
      tokens[
        sq * 96 + slot * 12 + (turn === "b" ? (channel + 6) % 12 : channel)
      ] = 1;
      index++;
    }
    if (index !== 64) throw Error("Invalid Maia position");
  }
  return tokens;
}
export function maia3Moves(fen: string, logits: Float32Array) {
  const board = new Chess(fen);
  const legal = board.moves({ verbose: true }).map((move) => {
    const uci = move.from + move.to + (move.promotion ?? "");
    return { uci, logit: logits[maia3Index(uci, board.turn() === "b")] };
  });
  if (!legal.length) return [];
  if (logits.length !== 4352 || legal.some((m) => !Number.isFinite(m.logit)))
    throw Error("Invalid Maia policy");
  const max = Math.max(...legal.map((m) => m.logit));
  const weights = legal.map((m) => Math.exp(m.logit - max));
  const total = weights.reduce((a, b) => a + b, 0);
  return legal
    .map(({ uci }, i) => ({ uci, probability: weights[i] / total }))
    .sort((a, b) => b.probability - a.probability);
}

// Only use positions before the actual branch. The historical continuation is private to the lesson.
export function precedingPositions(chess: Chess, pgn?: string | null) {
  const moves = chess.history({ verbose: true });
  const previous = moves.slice(-7).map((m) => m.before);
  if (previous.length === 7 || !pgn) return previous;
  try {
    const source = new Chess();
    source.loadPgn(pgn);
    const start = previous[0] ?? chess.fen();
    const line = source.history({ verbose: true }).map((m) => m.before);
    const at = line.indexOf(start);
    if (at > 0)
      return [
        ...line.slice(Math.max(0, at + previous.length - 7), at),
        ...previous,
      ];
  } catch {
    /* An incomplete game still has a playable local line. */
  }
  return previous;
}
