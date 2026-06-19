import { Chess, SQUARES } from "chess.js";
import type { ChessgroundKey as Key } from "@/components/chessboard/chessground-runtime";

export function parseBestMove(line: string): string | null {
  if (!line.startsWith("bestmove")) return null;
  const parts = line.split(" ");
  return parts[1] && parts[1] !== "(none)" ? parts[1].toLowerCase() : null;
}

export function parseUciMove(uci: string): { from: string; to: string; promotion?: string } | null {
  const clean = uci.toLowerCase().trim();
  const squares = clean.match(/[a-h][1-8]/g) ?? [];
  if (squares.length < 2) return null;
  const from = squares[0];
  const to = squares[1];
  if (!from || !to) return null;
  const promotion =
    clean.length >= 5 && /[qrbn]$/.test(clean) ? clean.slice(-1) : undefined;
  return { from, to, promotion };
}

export function buildLegalUciSetForFen(fen: string): Set<string> {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    return new Set<string>();
  }

  return new Set(
    chess
      .moves({ verbose: true })
      .map((move) => `${move.from}${move.to}${move.promotion ?? ""}`.toLowerCase()),
  );
}

export function isUciLegalForFen(uci: string | null, legalMoves: Set<string>): boolean {
  if (!uci) return false;
  if (legalMoves.size === 0) return true;
  return legalMoves.has(uci.toLowerCase());
}

export function toDests(chess: Chess): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>();
  SQUARES.forEach((square) => {
    const moves = chess.moves({ square, verbose: true });
    if (moves.length) {
      dests.set(
        square as Key,
        moves.map((move) => move.to as Key),
      );
    }
  });
  return dests;
}
