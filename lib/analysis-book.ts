import {
  ChildNode,
  PgnParser,
  emptyHeaders,
  parseVariant,
  startingPosition,
  type Game,
  type PgnNodeData,
  type Node,
} from "chessops/pgn";
import { makeFen } from "chessops/fen";
import { makeSan, parseSan } from "chessops/san";
import { makeSquare, makeUci } from "chessops/util";
import { isDrop, type Move } from "chessops/types";
import { normalizeMove, type Position } from "chessops/chess";
import type {
  AnalysisBoardNotationTree,
  AnalysisBoardNotationNode,
} from "./analysis-board-notation";
import type { AnalysisCursorState } from "./analysis-board-storage";
import { normalizePgnForImport } from "./pgn-normalization";

export type RecordGame = Game<PgnNodeData>;
export const variants = [
  "Chess960",
  "Atomic",
  "Crazyhouse",
  "Antichess",
  "Horde",
  "Racing Kings",
  "King of the Hill",
  "Three-check",
];
export function variantName(game: RecordGame) {
  const name = game.headers.get("Variant") || "Standard";
  const rules = parseVariant(name);
  if (!rules) throw Error("Unsupported variant: " + name);
  if (rules === "chess")
    return /960|fischer|wild/i.test(name) ? "Chess960" : "Standard";
  return variants.find((v) => parseVariant(v) === rules)!;
}
export function readBook(raw: string) {
  if (raw.length > 4_000_000) throw Error("Choose a PGN under 4 MB.");
  const games: RecordGame[] = [];
  let failed = false;
  new PgnParser(
    (game, error) => {
      if (error || games.length >= 500) failed = true;
      else games.push(game);
    },
    emptyHeaders,
    500000,
  ).parse(normalizePgnForImport(raw));
  if (failed || !games.length)
    throw Error("Choose a valid collection of up to 500 games.");
  return games;
}
export function gameTitle(game: RecordGame, index: number) {
  const h = game.headers,
    names = [h.get("White"), h.get("Black")].filter((v) => v && v !== "?");
  return names.length
    ? names.join(" – ")
    : h.get("Event") || h.get("Variant") || "Game " + (index + 1);
}
export type Point = {
  id: string;
  pos: Position;
  cursor: AnalysisCursorState;
  parent?: Point;
  node: Node<PgnNodeData>;
  next: Point[];
  move?: Move;
};
export function indexGame(game: RecordGame) {
  const start = startingPosition(game.headers).unwrap();
  const rootFen = makeFen(start.toSetup());
  const tree: AnalysisBoardNotationTree = {
    rootFen,
    startTurn: start.turn === "white" ? "w" : "b",
    startMoveNumber: start.fullmoves,
    root: { children: [] },
  };
  const root: Point = {
    pos: start,
    id: "main:0",
    cursor: { kind: "mainline", ply: 0 },
    node: game.moves,
    next: [],
  };
  const points = new Map([[root.id, root]]);
  const annotations: Record<string, string> = {
    "main:0": game.comments?.join(" ") || "",
  };
  let end = root;
  function visit(
    parent: Point,
    dest: AnalysisBoardNotationNode[],
    ply: number,
  ) {
    for (const [i, node] of parent.node.children.entries()) {
      if (ply > 600 || points.size >= 2500)
        throw Error("This game is too large to analyze.");
      const move = parseSan(parent.pos, node.data.san);
      if (!move || parent.pos.isEnd())
        throw Error("Illegal move: " + node.data.san);
      const pos = parent.pos.clone();
      pos.play(move);
      const main = i === 0 && parent.cursor.kind === "mainline";
      const lineId = String(points.size);
      const id = main ? "main:" + ply : "var:" + lineId + ":1";
      const cursor: AnalysisCursorState = main
        ? { kind: "mainline", ply }
        : { kind: "variation", anchorPly: ply - 1, lineId, step: 1 };
      const point: Point = { pos, node, parent, id, cursor, next: [], move };
      parent.next.push(point);
      points.set(id, point);
      if (main) end = point;
      annotations[id] = [
        ...(node.data.startingComments ?? []),
        ...(node.data.comments ?? []),
      ].join(" ");
      const entry: AnalysisBoardNotationNode = {
        ...cursor,
        id,
        ply,
        san: node.data.san,
        nags: node.data.nags,
        from: isDrop(move) ? move.role : makeSquare(move.from),
        to: makeSquare(move.to),
        children: [],
      };
      dest.push(entry);
      visit(point, entry.children, ply + 1);
    }
  }
  visit(root, tree.root.children, 1);
  return { root, end, tree, points, annotations };
}
export function addMove(point: Point, move: Move) {
  const pos = point.pos;
  if (pos.isEnd() || !pos.isLegal(move)) throw Error("Illegal move");
  const uci = makeUci(normalizeMove(pos, move));
  const found = point.next.find(
    (p) => p.move && makeUci(normalizeMove(pos, p.move)) === uci,
  );
  if (found) return found.node;
  const node = new ChildNode<PgnNodeData>({ san: makeSan(pos, move) });
  point.node.children.push(node);
  return node;
}
