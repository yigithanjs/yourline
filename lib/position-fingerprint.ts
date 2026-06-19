import { Chess } from "chess.js";
import type { QuickPlayPuzzleRecord } from "@/lib/quick-play-feedback";

export type PositionFingerprint = {
  slug: string;
  label: string;
};

export type FingerprintPositionContext = {
  id: string;
  fen: string;
};

export type PositionFingerprintSessionStat = {
  slug: string;
  label: string;
  count: number;
  averageAccuracy: number;
};

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

function toFileIndex(square: string): number {
  const file = square[0]?.toLowerCase() ?? "a";
  const idx = FILES.indexOf(file);
  return idx === -1 ? 0 : idx;
}

function hasPawnOnFile(pawns: string[], fileIndex: number): boolean {
  return pawns.some((square) => toFileIndex(square) === fileIndex);
}

function countPawnsInFiles(pawns: string[], minFileIndex: number, maxFileIndex: number): number {
  return pawns.filter((square) => {
    const idx = toFileIndex(square);
    return idx >= minFileIndex && idx <= maxFileIndex;
  }).length;
}

function collectPawns(chess: Chess): { white: string[]; black: string[] } {
  const white: string[] = [];
  const black: string[] = [];

  const board = chess.board();
  for (let rank = 0; rank < board.length; rank += 1) {
    const row = board[rank];
    if (!row) continue;
    for (let file = 0; file < row.length; file += 1) {
      const piece = row[file];
      if (!piece || piece.type !== "p") continue;
      const square = `${FILES[file]}${8 - rank}`;
      if (piece.color === "w") {
        white.push(square);
      } else {
        black.push(square);
      }
    }
  }

  return { white, black };
}

function isIsolatedPawn(square: string, sameColorPawns: string[]): boolean {
  const file = toFileIndex(square);
  const leftSupported = file > 0 && hasPawnOnFile(sameColorPawns, file - 1);
  const rightSupported = file < 7 && hasPawnOnFile(sameColorPawns, file + 1);
  return !leftSupported && !rightSupported;
}

function classifyFromPawns(whitePawns: string[], blackPawns: string[]): PositionFingerprint {
  const whiteCenter = whitePawns.filter((square) => {
    const file = square[0];
    return file === "d" || file === "e";
  }).length;
  const blackCenter = blackPawns.filter((square) => {
    const file = square[0];
    return file === "d" || file === "e";
  }).length;

  const whiteD4 = whitePawns.includes("d4");
  const blackD5 = blackPawns.includes("d5");
  const whiteE4 = whitePawns.includes("e4");
  const blackE5 = blackPawns.includes("e5");

  if ((whiteD4 && blackD5) || (whiteE4 && blackE5)) {
    return { slug: "closed-center", label: "Closed center" };
  }

  if (whiteCenter + blackCenter <= 1) {
    return { slug: "open-center", label: "Open center" };
  }

  const whiteDIsolated = whitePawns.some(
    (square) => square[0] === "d" && isIsolatedPawn(square, whitePawns),
  );
  const blackDIsolated = blackPawns.some(
    (square) => square[0] === "d" && isIsolatedPawn(square, blackPawns),
  );
  if (whiteDIsolated || blackDIsolated) {
    return { slug: "isolated-d-pawn", label: "Isolated d-pawn" };
  }

  const whiteKingSide = countPawnsInFiles(whitePawns, 5, 7);
  const blackKingSide = countPawnsInFiles(blackPawns, 5, 7);
  if (Math.abs(whiteKingSide - blackKingSide) >= 2) {
    return { slug: "kingside-imbalance", label: "Kingside imbalance" };
  }

  const whiteQueenSide = countPawnsInFiles(whitePawns, 0, 2);
  const blackQueenSide = countPawnsInFiles(blackPawns, 0, 2);
  if (Math.abs(whiteQueenSide - blackQueenSide) >= 2) {
    return { slug: "queenside-majority", label: "Queenside majority race" };
  }

  return { slug: "mixed-structure", label: "Mixed structure" };
}

export function classifyPositionFingerprint(fen: string): PositionFingerprint {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    return { slug: "invalid-fen", label: "Invalid FEN" };
  }

  const pawns = collectPawns(chess);
  return classifyFromPawns(pawns.white, pawns.black);
}

export function computeFingerprintSessionStats(params: {
  positions: FingerprintPositionContext[];
  puzzleRecords: QuickPlayPuzzleRecord[];
}): PositionFingerprintSessionStat[] {
  const positionById = new Map<string, FingerprintPositionContext>();
  params.positions.forEach((position) => {
    positionById.set(position.id, position);
  });

  const accumulator = new Map<
    string,
    { label: string; count: number; accuracyTotal: number }
  >();

  params.puzzleRecords.forEach((record) => {
    const position = positionById.get(record.positionId);
    if (!position) return;
    const fingerprint = classifyPositionFingerprint(position.fen);
    if (fingerprint.slug === "invalid-fen") return;
    const current = accumulator.get(fingerprint.slug) ?? {
      label: fingerprint.label,
      count: 0,
      accuracyTotal: 0,
    };
    current.count += 1;
    current.accuracyTotal += record.puzzleAccuracy;
    accumulator.set(fingerprint.slug, current);
  });

  return [...accumulator.entries()]
    .map(([slug, value]) => ({
      slug,
      label: value.label,
      count: value.count,
      averageAccuracy: value.count > 0 ? value.accuracyTotal / value.count : 0,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
