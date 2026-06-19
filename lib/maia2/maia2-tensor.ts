import { Chess } from "chess.js";

import { MAIA2_MOVE_SPACE, MAIA2_MOVE_TO_INDEX, mirrorMaia2Move } from "@/lib/maia2/maia2-move-space";

const PIECE_TO_CHANNEL: Record<string, number> = {
  P: 0,
  N: 1,
  B: 2,
  R: 3,
  Q: 4,
  K: 5,
  p: 6,
  n: 7,
  b: 8,
  r: 9,
  q: 10,
  k: 11,
};

type PreparedMaia2Input = {
  boards: Float32Array;
  legalIndices: number[];
  blackToMove: boolean;
};

function swapPieceColor(piece: string): string {
  return piece === piece.toUpperCase() ? piece.toLowerCase() : piece.toUpperCase();
}

function mirrorCastlingRights(castling: string): string {
  if (castling === "-") return "-";
  let mirrored = "";
  if (castling.includes("k")) mirrored += "K";
  if (castling.includes("q")) mirrored += "Q";
  if (castling.includes("K")) mirrored += "k";
  if (castling.includes("Q")) mirrored += "q";
  return mirrored || "-";
}

function mirrorEpSquare(ep: string): string {
  if (ep === "-") return "-";
  return `${ep[0]}${9 - Number(ep[1])}`;
}

function mirrorFenForBlackToMove(fen: string): string {
  const parts = fen.split(" ");
  const placement = parts[0] ?? "";
  const ranks = placement.split("/");
  const mirroredRanks = [...ranks]
    .reverse()
    .map((rank) =>
      rank
        .split("")
        .map((char) => (/[a-zA-Z]/.test(char) ? swapPieceColor(char) : char))
        .join(""),
    )
    .join("/");
  return [
    mirroredRanks,
    "w",
    mirrorCastlingRights(parts[2] ?? "-"),
    mirrorEpSquare(parts[3] ?? "-"),
    parts[4] ?? "0",
    parts[5] ?? "1",
  ].join(" ");
}

function writePieceChannels(tensor: Float32Array, placement: string) {
  const ranks = placement.split("/");
  for (let fenRankIndex = 0; fenRankIndex < ranks.length; fenRankIndex += 1) {
    const rankText = ranks[fenRankIndex] ?? "";
    const rank = 7 - fenRankIndex;
    let file = 0;
    for (const char of rankText) {
      const emptyCount = Number(char);
      if (Number.isInteger(emptyCount) && emptyCount > 0) {
        file += emptyCount;
        continue;
      }
      const channel = PIECE_TO_CHANNEL[char];
      if (channel !== undefined && file < 8) {
        tensor[channel * 64 + rank * 8 + file] = 1;
      }
      file += 1;
    }
  }
}

function fillChannel(tensor: Float32Array, channel: number, value: number) {
  const offset = channel * 64;
  tensor.fill(value, offset, offset + 64);
}

export function prepareMaia2Input(fen: string): PreparedMaia2Input {
  const original = new Chess(fen);
  const blackToMove = original.turn() === "b";
  const maiaFen = blackToMove ? mirrorFenForBlackToMove(fen) : fen;
  const parts = maiaFen.split(" ");
  const tensor = new Float32Array(18 * 8 * 8);

  writePieceChannels(tensor, parts[0] ?? "");
  fillChannel(tensor, 12, 1);
  const castling = parts[2] ?? "-";
  if (castling.includes("K")) fillChannel(tensor, 13, 1);
  if (castling.includes("Q")) fillChannel(tensor, 14, 1);
  if (castling.includes("k")) fillChannel(tensor, 15, 1);
  if (castling.includes("q")) fillChannel(tensor, 16, 1);
  const ep = parts[3] ?? "-";
  if (ep !== "-") {
    const file = ep.charCodeAt(0) - "a".charCodeAt(0);
    const rank = Number(ep[1]) - 1;
    if (file >= 0 && file < 8 && rank >= 0 && rank < 8) {
      tensor[17 * 64 + rank * 8 + file] = 1;
    }
  }

  const legalIndices = original
    .moves({ verbose: true })
    .map((move) => {
      const uci = `${move.from}${move.to}${move.promotion ?? ""}`;
      return MAIA2_MOVE_TO_INDEX.get(blackToMove ? mirrorMaia2Move(uci) : uci) ?? null;
    })
    .filter((index): index is number => index !== null)
    .sort((a, b) => a - b);

  if (MAIA2_MOVE_SPACE.length !== 1880) {
    throw new Error(`Unexpected Maia-2 move space size: ${MAIA2_MOVE_SPACE.length}`);
  }

  return { boards: tensor, legalIndices, blackToMove };
}
