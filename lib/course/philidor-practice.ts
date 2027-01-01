import { Chess, DEFAULT_POSITION } from "chess.js";
import { blank, newLesson, position, type Mark, type Scene } from "./model";

// Philidor, Analysis of the Game of Chess (1790), first and second blindfold matches.
// https://www.chessage.com/books/philidor-analysis/blindfold-match-1783
// https://www.chessage.com/books/philidor-analysis/blindfold-match-1788
const scores = [
  "e4 c5 Bc4 e6 Qe2 Nc6 c3 a6 a4 b6 f4 d6 Nf3 Nge7 Ba2 g6 d3 Bg7 Be3 d5 Nbd2 O-O O-O f5 e5 h6 d4 c4 b4 b5 Bb1 Bd7 Bc2 Qc7 h3 Kh7 Kh2 Na7 g4 bxa4 Bxa4 Nb5 Bxb5 Bxb5 Rg1 Rg8 Rg3 a5 bxa5 Rxa5 Rgg1 Rga8 Rxa5 Qxa5 Rc1 Qa3 Nf1 Qb3 Qd1 Ra2+ Bd2 Qxd1 Rxd1 Ba4 Rb1 Bb3 Kg3 Nc6 Ne3 Bf8 Bc1 Ba3 h4 Bxc1 Rxc1 Ne7 h5 Re2 Re1 Rxe1 Nxe1 fxg4 Kxg4 Nf5 Nxf5 gxf5+ Kg3 Bd1 Nf3 Bxf3 Kxf3 Kg7 Ke3 Kf7 Kd2 Ke7 Kc2 Kd7 Kb2 Kc6 Ka3 Kb5",
  "e4 c5 Qh5+ g6 Qxc5 Nc6 c3 e5 Qe3 Nf6 h3 d5 exd5 Nxd5 Qe2 Nf4 Qf3 Bh6 Bb5 O-O Qe4 Bf5 Qc4+ Kh8 Qf1 Bd3 Bxd3 Nxd3+ Ke2 Rxf2+ Qxf2 Nxf2 Kxf2 Qd3 Ne2 Rf8+ Ke1 e4 Rf1 Rxf1+ Kxf1 Qc2 Ke1 Ne5 Na3 Nd3+",
  "e4 e5 Bc4 c6 Qe2 d6 c3 f5 d3 Nf6 exf5 Bxf5 d4 e4 Bg5 d5 Bb3 Bd6 Nd2 Nbd7 h3 h6 Be3 Qe7 f4 h5 c4 a6 cxd5 cxd5 Qf2 O-O Ne2 b5 O-O Nb6 Ng3 g6 Rac1 Nc4 Nxf5 gxf5 Qg3+ Qg7 Qxg7+ Kxg7 Bxc4 bxc4 g3 Rab8 b3 Ba3 Rc2 cxb3 axb3 Rfc8 Rxc8 Rxc8 Ra1 Bb4 Rxa6 Rc3 Kf2 Rd3 Ra2 Bxd2 Rxd2 Rxb3 Rc2 h4 Rc7+ Kg6 gxh4 Nh5 Rd7 Nxf4 Bxf4 Rf3+ Kg2 Rxf4 Rxd5 Rf3 Rd8 Rd3 d5 f4 d6 Rd2+ Kf1 Kf7 h5 e3 h6 f3",
];
const odds = new Chess();
odds.remove("f7");

type Exercise = {
  opponent: string;
  year: string;
  start: number;
  plies: number;
  prompt: string;
  principle: string;
  explanation: string;
  marks: Mark[];
};
export const drills: Exercise[] = [
  {
    opponent: "Bowdler",
    year: "1783",
    start: 27,
    plies: 3,
    prompt: "In 1783, Philidor played three games at once with his back to the boards. Bowdler was one of his opponents.",
    principle: "Look at the pawns first.",
    explanation:
      "Have a look at White’s bishop. How’s it going to get out? Philidor closed the diagonal, and White had to bring the bishop all the way back.",
    marks: [
      { orig: "b1", brush: "blue" },
      { orig: "c4", brush: "green" },
      { orig: "b5", dest: "c4", brush: "green" },
    ],
  },
  {
    opponent: "Leycester",
    year: "1788",
    start: 9,
    plies: 5,
    prompt:
      "Five years later, Philidor played three games blindfold again. He even gave Leycester a head start by playing without his f-pawn.",
    principle: "Put two pawns in the centre.",
    explanation:
      "So why bother putting two pawns in the centre if White can take one? Well, look where Philidor’s knight ends up when White takes.",
    marks: [
      { orig: "d5", brush: "green" },
      { orig: "d5", dest: "e3", brush: "blue" },
    ],
  },
  {
    opponent: "Brühl",
    year: "1783",
    start: 7,
    plies: 5,
    prompt: "Remember the game against Bowdler? At the very same time, Philidor was playing this game against Count Brühl.",
    principle: "Keep your c- and f-pawns free.",
    explanation:
      "There’s the exchange Philidor wanted. White’s central pawn is gone. Philidor’s still got both of his, and his bishop’s out.",
    marks: [
      { orig: "d6", brush: "green" },
      { orig: "e5", brush: "green" },
      { orig: "f5", brush: "blue" },
    ],
  },
];

export const practiceLesson = {
  ...newLesson("philidor"),
  scenes: drills.map(({ start, plies, opponent, year }, i): Scene => {
    const moves = scores[i].split(" ");
    const root = i === 1 ? odds.fen() : DEFAULT_POSITION;
    return {
      ...blank(),
      label: opponent,
      mode: "play",
      side: "black",
      fen: position(root, moves.slice(0, start)).fen(),
      line: moves.slice(start, start + plies),
      game: {
        moves,
        startPly: start,
        root,
        headers: {
          White: opponent,
          Black: "Philidor",
          Site: "London",
          Date: year + ".??.??",
          ...(i === 1 ? { SetUp: "1", FEN: root } : {}),
        },
      },
    };
  }),
};

export function practiceBoard(index: number, line: string[]) {
  const { root, moves, startPly } = practiceLesson.scenes[index].game!;
  return position(root ?? DEFAULT_POSITION, [
    ...moves.slice(0, startPly),
    ...line,
  ]);
}

export function sharedMoves(index: number, line: string[]) {
  const main = practiceLesson.scenes[index].line;
  let common = 0;
  while (common < main.length && main[common] === line[common]) common++;
  return common;
}

export function compare(index: number, line: string[]) {
  const main = practiceLesson.scenes[index].line;
  const shared = sharedMoves(index, line);
  if (shared === main.length) return "You played Philidor’s whole line.";
  if (shared === line.length) return "You followed Philidor up to here.";
  if (shared)
    return (
      "You both played " +
      main[shared - 2] +
      ". Then you chose " +
      line[shared] +
      " and Philidor played " +
      main[shared] +
      "."
    );
  if (!line.length) return "Here’s how Philidor played.";
  if (line.filter((_, n) => n % 2 === 0).includes(main[0]))
    return "You played " + main[0] + " later. Philidor started with it.";
  return "You chose " + line[0] + ". Philidor played " + main[0] + ".";
}

export function takeaway(index: number, line: string[]) {
  const moves = line.filter((_, n) => n % 2 === 0);
  if (index === 0)
    return moves.includes("c4")
      ? "Like Philidor, you closed the bishop’s diagonal with c4."
      : "Look back at Bowdler’s bishop. The pawn on c4 cut off its diagonal.";
  if (index === 1) {
    const push = moves.indexOf("d5");
    const centre =
      push >= 0 && practiceBoard(index, line.slice(0, 2 * push + 1)).get("e5");
    return centre && centre.type === "p" && centre.color === "b"
      ? "You put both pawns in the centre against Leycester."
      : "Against Leycester, the pawn exchange gave Philidor’s knight a central square.";
  }
  return moves.includes("f5")
    ? "You challenged Brühl’s centre with your f-pawn."
    : "Against Brühl, Philidor used a wing pawn to challenge the centre.";
}
