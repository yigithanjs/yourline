const FILES = "abcdefgh";
const PROMOTION_PIECES = ["q", "r", "b", "n"] as const;

function squareName(file: number, rank: number): string {
  return `${FILES[file]}${rank + 1}`;
}

function isInside(file: number, rank: number): boolean {
  return file >= 0 && file < 8 && rank >= 0 && rank < 8;
}

function squareIndex(file: number, rank: number): number {
  return rank * 8 + file;
}

function queenMovesFrom(file: number, rank: number): string[] {
  const from = squareName(file, rank);
  const targets: { index: number; uci: string }[] = [];
  const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const;

  for (const [df, dr] of directions) {
    let nextFile = file + df;
    let nextRank = rank + dr;
    while (isInside(nextFile, nextRank)) {
      targets.push({
        index: squareIndex(nextFile, nextRank),
        uci: `${from}${squareName(nextFile, nextRank)}`,
      });
      nextFile += df;
      nextRank += dr;
    }
  }

  return targets.sort((a, b) => b.index - a.index).map((target) => target.uci);
}

function knightMovesFrom(file: number, rank: number): string[] {
  const from = squareName(file, rank);
  const targets = [
    [file + 1, rank + 2],
    [file - 1, rank + 2],
    [file + 2, rank + 1],
    [file - 2, rank + 1],
    [file + 2, rank - 1],
    [file - 2, rank - 1],
    [file + 1, rank - 2],
    [file - 1, rank - 2],
  ]
    .filter(([nextFile, nextRank]) => isInside(nextFile, nextRank))
    .map(([nextFile, nextRank]) => ({
      index: squareIndex(nextFile, nextRank),
      uci: `${from}${squareName(nextFile, nextRank)}`,
    }));

  return targets.sort((a, b) => b.index - a.index).map((target) => target.uci);
}

function promotionMoves(): string[] {
  const moves: string[] = [];
  for (const file of FILES) {
    for (const piece of PROMOTION_PIECES) {
      moves.push(`${file}7${file}8${piece}`);
    }
    if (file !== "a") {
      const leftFile = FILES[FILES.indexOf(file) - 1];
      for (const piece of PROMOTION_PIECES) {
        moves.push(`${file}7${leftFile}8${piece}`);
      }
    }
    if (file !== "h") {
      const rightFile = FILES[FILES.indexOf(file) + 1];
      for (const piece of PROMOTION_PIECES) {
        moves.push(`${file}7${rightFile}8${piece}`);
      }
    }
  }
  return moves;
}

export function buildMaia2MoveSpace(): string[] {
  const moves: string[] = [];
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      moves.push(...queenMovesFrom(file, rank));
      moves.push(...knightMovesFrom(file, rank));
    }
  }
  moves.push(...promotionMoves());
  return moves;
}

export const MAIA2_MOVE_SPACE = buildMaia2MoveSpace();
export const MAIA2_MOVE_TO_INDEX = new Map(MAIA2_MOVE_SPACE.map((move, index) => [move, index]));

export function mirrorMaia2Move(uci: string): string {
  if (uci.length < 4) return uci;
  const mirrorSquare = (square: string) => `${square[0]}${9 - Number(square[1])}`;
  return `${mirrorSquare(uci.slice(0, 2))}${mirrorSquare(uci.slice(2, 4))}${uci.slice(4)}`;
}

