import { turnFromFen } from "@/lib/eval-orientation";

export type AnalysisBoardMove = {
  san: string;
  nags?: number[];
  from: string;
  to: string;
  promotion?: string | null;
};

export type AnalysisBoardVariationLine = {
  id: string;
  moves: AnalysisBoardMove[];
  studentSteps?:number;
};

export type AnalysisBoardVariationGroup = {
  anchorPly: number;
  lines: AnalysisBoardVariationLine[];
};

export type AnalysisBoardMoveRow = {
  moveNumber: number;
  white?: { ply: number; san: string };
  black?: { ply: number; san: string };
};

export type AnalysisBoardNotationNode = {
  id: string;
  san: string;
  nags?: number[];
  from: string;
  to: string;
  promotion?: string | null;
  ply: number;
  kind: "mainline" | "variation";
  mainlinePly?: number;
  anchorPly?: number;
  lineId?: string;
  step?: number;
  lineIds?:string[];
  student?:boolean;
  children: AnalysisBoardNotationNode[];
};

export type AnalysisBoardNotationTree = {
  rootFen: string;
  startTurn: "w" | "b";
  startMoveNumber: number;
  root: { children: AnalysisBoardNotationNode[] };
};

function moveNumberFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const parsed = Number(parts[5] ?? "1");
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.floor(parsed);
}

function advanceNotationContext(
  turn: "w" | "b",
  moveNumber: number,
): { turn: "w" | "b"; moveNumber: number } {
  if (turn === "w") {
    return { turn: "b", moveNumber };
  }
  return { turn: "w", moveNumber: moveNumber + 1 };
}

function movesEqual(a: AnalysisBoardNotationNode, b: AnalysisBoardMove): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    (a.promotion ?? null) === (b.promotion ?? null)
  );
}

function findMergeChild(
  children: AnalysisBoardNotationNode[],
  move: AnalysisBoardMove,
): AnalysisBoardNotationNode | null {
  return children.find((child) => movesEqual(child, move)) ?? null;
}

export function analysisBoardAnchorKey(anchorPly: number) {
  return `ply:${anchorPly}`;
}

export function analysisBoardMainAnnotationKey(ply: number) {
  return `main:${ply}`;
}

export function analysisBoardVariationAnnotationKey(
  lineId: string,
  step: number,
) {
  return `var:${lineId}:${step}`;
}

export function buildAnalysisBoardMoveRows(
  moves: AnalysisBoardMove[],
  rootFen: string,
): AnalysisBoardMoveRow[] {
  const rows: AnalysisBoardMoveRow[] = [];
  let turn = turnFromFen(rootFen);
  let moveNumber = moveNumberFromFen(rootFen);

  for (let i = 0; i < moves.length; i += 1) {
    const move = moves[i];
    if (!move) continue;
    const ply = i + 1;

    if (turn === "w") {
      rows.push({
        moveNumber,
        white: { ply, san: move.san },
      });
    } else {
      const last = rows[rows.length - 1];
      if (last && last.moveNumber === moveNumber && !last.black) {
        last.black = { ply, san: move.san };
      } else {
        rows.push({
          moveNumber,
          black: { ply, san: move.san },
        });
      }
    }

    const next = advanceNotationContext(turn, moveNumber);
    turn = next.turn;
    moveNumber = next.moveNumber;
  }

  return rows;
}

export function buildAnalysisBoardNotationTree(params: {
  rootFen: string;
  mainlineMoves: AnalysisBoardMove[];
  variationGroups: Record<string, AnalysisBoardVariationGroup>;
}): AnalysisBoardNotationTree {
  const root: AnalysisBoardNotationTree["root"] = { children: [] };
  const mainlineNodes: AnalysisBoardNotationNode[] = [];

  let parent = root;
  params.mainlineMoves.forEach((move, index) => {
    const ply = index + 1;
    const node: AnalysisBoardNotationNode = {
      id: `main:${ply}`,
      san: move.san,
      nags: move.nags,
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? null,
      ply,
      kind: "mainline",
      mainlinePly: ply,
      children: [],
    };
    parent.children[0] = node;
    mainlineNodes.push(node);
    parent = node;
  });

  Object.values(params.variationGroups)
    .sort((a, b) => a.anchorPly - b.anchorPly)
    .forEach((group) => {
      const parentNode =
        group.anchorPly <= 0 ? root : mainlineNodes[group.anchorPly - 1];
      if (!parentNode) return;

      group.lines.forEach((line) => {
          let cursor = parentNode;
          line.moves.forEach((move, index) => {
            const step = index + 1;
            const ply = group.anchorPly + step;
            let child = findMergeChild(cursor.children, move);
            if (!child) {
              child = {
                id: `var:${line.id}:${step}`,
                san: move.san,
      nags: move.nags,
                from: move.from,
                to: move.to,
                promotion: move.promotion ?? null,
                ply,
                kind: "variation",
                anchorPly: group.anchorPly,
                lineId: line.id,
                step,
                children: [],
              };
              cursor.children.push(child);
            }
            if(child.kind==="variation"){
              (child.lineIds??=[]).push(line.id);
              if(step<=(line.studentSteps??0)) child.student=true;
            }
            cursor = child;
          });
        });
    });

  return {
    rootFen: params.rootFen,
    startTurn: turnFromFen(params.rootFen),
    startMoveNumber: moveNumberFromFen(params.rootFen),
    root,
  };
}

export function analysisBoardPlyIsWhite(
  ply: number,
  tree: Pick<AnalysisBoardNotationTree, "startTurn">,
): boolean {
  return tree.startTurn === "w" ? ply % 2 === 1 : ply % 2 === 0;
}

export function analysisBoardMoveNumberForPly(
  ply: number,
  tree: Pick<AnalysisBoardNotationTree, "startTurn" | "startMoveNumber">,
): number {
  return (
    tree.startMoveNumber +
    (tree.startTurn === "w" ? Math.floor((ply - 1) / 2) : Math.floor(ply / 2))
  );
}

export function analysisBoardMoveIndexLabel(
  ply: number,
  tree: Pick<AnalysisBoardNotationTree, "startTurn" | "startMoveNumber">,
): string {
  const moveNumber = analysisBoardMoveNumberForPly(ply, tree);
  return analysisBoardPlyIsWhite(ply, tree) ? `${moveNumber}.` : `${moveNumber}...`;
}
