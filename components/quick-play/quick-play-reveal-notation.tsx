"use client";

import {
  createElement,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";

type FullGameMove = {
  san: string;
  from?: string;
  to: string;
  promotion?: string | null;
};

type BranchAnchor = { section: "fullgame"; ply: number };

type MoveQuality = "neutral" | "yellow" | "orange" | "red";

type ResolvedVariationLine = {
  anchor: BranchAnchor;
  id: string;
  moves: FullGameMove[];
  cursor: number;
  kind: "user_trial" | "analysis";
  label?: string;
  moveQuality?: MoveQuality[];
};

type MoveQualityClassResolver = (
  lineId: string,
  moveIndex: number,
  moveQuality?: MoveQuality[],
) => string;

type QuickPlayRevealNotationProps = {
  revealNotationRef: RefObject<HTMLDivElement | null>;
  firstHighlightedMoveRef: RefObject<HTMLElement | null>;
  mainlineMoves: FullGameMove[];
  variationsByAnchorPly: Record<number, ResolvedVariationLine[]>;
  annotationsByPly: Map<number, string>;
  branchMode: boolean;
  branchAnchor: BranchAnchor | null;
  branchLineId: string | null;
  branchCursor: number;
  fullGameCursor: number | null;
  hasAnswerSegment: boolean;
  highlightStartPly: number;
  highlightEndPly: number;
  yourLineText: string;
  stepText: string;
  targetLineEndsHereText: string;
  onDeleteBranchLine: (params: { anchor: BranchAnchor; lineId: string }) => void;
  onOpenVariationMove: (anchor: BranchAnchor, lineId: string, step: number) => void;
  getUserTrialMoveQualityClass: MoveQualityClassResolver;
  onFullGameJump: (ply: number) => void;
};

type NotationNode = {
  id: string;
  san: string;
  from?: string;
  to: string;
  promotion?: string | null;
  ply: number;
  kind: "mainline" | "variation";
  lineKind?: ResolvedVariationLine["kind"];
  label?: string;
  moveQuality?: MoveQuality[];
  lineMoveCount?: number;
  anchor?: BranchAnchor;
  lineId?: string;
  step?: number;
  lineRefs?: VariationLineRef[];
  children: NotationNode[];
};

type VariationLineRef = {
  lineId: string;
  step: number;
  kind: ResolvedVariationLine["kind"];
  label?: string;
  moveQuality?: MoveQuality[];
  lineMoveCount: number;
  anchor: BranchAnchor;
};

type RenderEntry = {
  node: NotationNode;
  ply: number;
};

type RenderArgs = {
  isMainline: boolean;
  parentNode: { children: NotationNode[]; lineRefs?: VariationLineRef[] };
  parenthetical: boolean;
};

function moveNumberForPly(ply: number): number {
  return Math.floor((Math.max(1, ply) + 1) / 2);
}

function isWhitePly(ply: number): boolean {
  return ply % 2 === 1;
}

function moveIndexLabel(ply: number): string {
  return `${moveNumberForPly(ply)}${isWhitePly(ply) ? "." : "..."}`;
}

function notationPath(node: NotationNode): string {
  if (node.kind === "mainline") return `main.${node.ply}`;
  return `var.${node.anchor?.ply ?? 0}.${node.lineId ?? ""}.${node.step ?? 0}`;
}

function movesEqual(a: NotationNode, b: FullGameMove): boolean {
  if (!a.from || !b.from) {
    return (
      !a.from &&
      !b.from &&
      a.san === b.san &&
      a.to === b.to &&
      (a.promotion ?? null) === (b.promotion ?? null)
    );
  }
  return (
    a.from === b.from &&
    a.to === b.to &&
    (a.promotion ?? null) === (b.promotion ?? null)
  );
}

function findMergeChild(children: NotationNode[], move: FullGameMove): NotationNode | null {
  return children.find((child) => movesEqual(child, move)) ?? null;
}

function upsertLineRef(node: NotationNode, ref: VariationLineRef): void {
  const refs = node.lineRefs ?? [];
  const existingIdx = refs.findIndex((entry) => entry.lineId === ref.lineId);
  if (existingIdx === -1) {
    node.lineRefs = [...refs, ref];
    return;
  }

  const nextRefs = [...refs];
  nextRefs[existingIdx] = ref;
  node.lineRefs = nextRefs;
}

function getLineRef(
  node: NotationNode,
  lineId: string | null | undefined,
): VariationLineRef | null {
  if (!lineId) return null;
  return node.lineRefs?.find((ref) => ref.lineId === lineId) ?? null;
}

function getPrimaryLineRef(node: NotationNode): VariationLineRef | null {
  return node.lineRefs?.[0] ?? null;
}

function nodeContainsLineRef(
  node: { lineRefs?: VariationLineRef[] },
  lineId: string | null | undefined,
): boolean {
  return !!lineId && !!node.lineRefs?.some((ref) => ref.lineId === lineId);
}

function hasBranching(node: NotationNode | undefined, depth: number): boolean {
  if (!node) return false;
  if (depth <= 0) return true;
  if (node.children.length > 1) return true;
  return !!node.children[0] && hasBranching(node.children[0], depth - 1);
}

function shouldRenderParenthetical(node: { children: NotationNode[] }): boolean {
  const [, second, third] = node.children;
  return !third && !!second && !hasBranching(second, 6);
}

type LineMeta = { kind: ResolvedVariationLine["kind"]; label: string | undefined };

function buildNotationRoot(
  mainlineMoves: FullGameMove[],
  variationsByAnchorPly: Record<number, ResolvedVariationLine[]>,
): { children: NotationNode[]; lineMetaMap: Map<string, LineMeta> } {
  const root: { children: NotationNode[]; lineMetaMap: Map<string, LineMeta> } = {
    children: [],
    lineMetaMap: new Map(),
  };
  const mainlineNodes: NotationNode[] = [];
  let parent: { children: NotationNode[] } = root;

  mainlineMoves.forEach((move, index) => {
    const ply = index + 1;
    const node: NotationNode = {
      id: `main:${ply}`,
      san: move.san,
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? null,
      ply,
      kind: "mainline",
      children: [],
    };
    parent.children[0] = node;
    mainlineNodes.push(node);
    parent = node;
  });

  Object.entries(variationsByAnchorPly)
    .map(([anchorPly, lines]) => ({ anchorPly: Number(anchorPly), lines }))
    .filter((group) => Number.isFinite(group.anchorPly) && group.lines.length > 0)
    .sort((a, b) => a.anchorPly - b.anchorPly)
    .forEach((group) => {
      const parentNode = group.anchorPly <= 0 ? root : mainlineNodes[group.anchorPly - 1];
      if (!parentNode) return;

      group.lines.forEach((line) => {
        // Store line metadata so we can look up label/kind by lineId
        // regardless of whether its first move merges into the mainline tree.
        root.lineMetaMap.set(line.id, { kind: line.kind, label: line.label });

        let cursor: { children: NotationNode[] } = parentNode;
        line.moves.forEach((move, index) => {
          const step = index + 1;
          const ply = group.anchorPly + step;
          const existingChild = findMergeChild(cursor.children, move);
          const lineRef: VariationLineRef = {
            lineId: line.id,
            step,
            kind: line.kind,
            label: line.label,
            moveQuality: line.moveQuality,
            lineMoveCount: line.moves.length,
            anchor: line.anchor,
          };
          let child = existingChild;
          if (!child) {
            child = {
              id: `var:${line.id}:${step}`,
              san: move.san,
              from: move.from,
              to: move.to,
              promotion: move.promotion ?? null,
              ply,
              kind: "variation",
              lineKind: line.kind,
              label: line.label,
              moveQuality: line.moveQuality,
              lineMoveCount: line.moves.length,
              anchor: line.anchor,
              lineId: line.id,
              step,
              lineRefs: [lineRef],
              children: [],
            };
            cursor.children.push(child);
          } else if (child.kind === "variation" && child.lineKind !== "user_trial") {
            child.lineKind = line.kind;
            child.label = line.label;
            child.moveQuality = line.moveQuality;
            child.lineMoveCount = line.moves.length;
            child.anchor = line.anchor;
            child.lineId = line.id;
            child.step = step;
            upsertLineRef(child, lineRef);
          } else if (child.kind === "variation") {
            upsertLineRef(child, lineRef);
          }
          cursor = child;
        });
      });
    });

  return root;
}

function isSameAnchor(a: BranchAnchor | null, b: BranchAnchor | undefined): boolean {
  return !!a && !!b && a.section === b.section && a.ply === b.ply;
}

export function QuickPlayRevealNotation(props: QuickPlayRevealNotationProps) {
  const { lineMetaMap, ...root } = buildNotationRoot(props.mainlineMoves, props.variationsByAnchorPly);
  if (!root.children.length) return null;

  const makeEntries = (parent: { children: NotationNode[] }): RenderEntry[] =>
    parent.children.map((node) => ({ node, ply: node.ply }));

  const isNodeActive = (node: NotationNode): boolean => {
    if (node.kind === "mainline") {
      return (
        (!props.branchMode && props.fullGameCursor === node.ply) ||
        (props.branchMode &&
          props.branchCursor === 0 &&
          props.branchAnchor?.section === "fullgame" &&
          props.branchAnchor.ply === node.ply)
      );
    }
    const activeLineRef = getLineRef(node, props.branchLineId);
    if (activeLineRef) {
      return (
        props.branchMode &&
        isSameAnchor(props.branchAnchor, activeLineRef.anchor) &&
        props.branchCursor === activeLineRef.step
      );
    }
    return (
      props.branchMode &&
      isSameAnchor(props.branchAnchor, node.anchor) &&
      props.branchLineId === node.lineId &&
      props.branchCursor === node.step
    );
  };

  const openNode = (node: NotationNode) => {
    if (node.kind === "mainline") {
      props.onFullGameJump(node.ply);
      return;
    }
    const activeLineRef = getLineRef(node, props.branchLineId);
    if (activeLineRef) {
      props.onOpenVariationMove(activeLineRef.anchor, activeLineRef.lineId, activeLineRef.step);
      return;
    }
    if (!node.anchor || !node.lineId || node.step === undefined) return;
    props.onOpenVariationMove(node.anchor, node.lineId, node.step);
  };

  const childArgs = (entry: RenderEntry, isMainline: boolean): RenderArgs => ({
    isMainline,
    parentNode: entry.node,
    parenthetical: isMainline ? false : shouldRenderParenthetical(entry.node),
  });

  const renderComment = (text: string, key: string, className?: string): ReactNode =>
    createElement("span", { "data-part": "comment", key, className }, text);

  const renderMove = (entry: RenderEntry, args: RenderArgs, key: string): ReactNode => {
    const node = entry.node;
    const active = isNodeActive(node);
    const isAnswerMove =
      props.hasAnswerSegment &&
      node.kind === "mainline" &&
      node.ply >= props.highlightStartPly &&
      node.ply <= props.highlightEndPly;
    const withIndex =
      !args.isMainline &&
      (isWhitePly(entry.ply) ||
        (args.parentNode.children.length > 1 &&
          (!args.parenthetical || args.parentNode.children[0] !== node)));
    const activeLineRef = node.kind === "variation" ? getLineRef(node, props.branchLineId) : null;
    const qualityLineId = activeLineRef?.lineId ?? node.lineId;
    const qualityStep = activeLineRef?.step ?? node.step;
    const qualityMoveQuality = activeLineRef?.moveQuality ?? node.moveQuality;
    const qualityClass =
      node.kind === "variation" && qualityLineId && qualityStep !== undefined
        ? props.getUserTrialMoveQualityClass(
            qualityLineId,
            qualityStep - 1,
            qualityMoveQuality,
          )
        : "";
    const className = [
      active ? "active" : "",
      isAnswerMove ? "quick-play-answer-move" : "",
      node.kind === "variation" && node.lineKind === "user_trial" ? "quick-play-user-move" : "",
      qualityClass,
    ]
      .filter(Boolean)
      .join(" ");

    return createElement("button", { "data-part": "move",type:"button",
        key,
        ref:
          node.kind === "mainline" && node.ply === props.highlightStartPly
            ? props.firstHighlightedMoveRef
            : undefined,
        className: className || undefined,
        "data-path": notationPath(node),
        "aria-current": active ? "step" : undefined,
        tabIndex: 0,
        onClick: () => openNode(node),
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          event.preventDefault();
        },
        "data-ply": node.kind === "mainline" ? node.ply : undefined,
        "data-variation-line-id":
          node.kind === "variation" ? activeLineRef?.lineId ?? node.lineId : undefined,
        "data-variation-step":
          node.kind === "variation" ? activeLineRef?.step ?? node.step : undefined,
      },
      withIndex ? createElement("span", { "data-part": "index", key: "index" }, moveIndexLabel(entry.ply)) : null,
      createElement("span", { "data-part": "san", key: "san" }, node.san),
    );
  };

  const renderLines = (
    entries: RenderEntry[],
    args: RenderArgs,
    key: string,
  ): ReactNode | null => {
    if (!entries.length) return null;
    const lineArgs: RenderArgs = {
      isMainline: false,
      parentNode: args.parentNode,
      parenthetical: false,
    };

    if (args.parenthetical) {
      return createElement("span", { "data-part": "inline", key }, renderSidelineNodes(entries, lineArgs));
    }

    return createElement("span", { "data-part": "lines", key, className: entries.length === 1 ? "single" : undefined },
      entries.map((entry) => {
        // Resolve line metadata from the lineMetaMap first (handles the case
        // where the first move of a user_trial line is the same as mainline
        // and gets merged, so step may not equal 1 on the first variation node).
        const primaryLineRef = getPrimaryLineRef(entry.node);
        const resolvedLineId = primaryLineRef?.lineId ?? entry.node.lineId;
        const resolvedMeta = resolvedLineId ? lineMetaMap.get(resolvedLineId) : null;
        const effectiveKind = primaryLineRef?.kind ?? resolvedMeta?.kind ?? entry.node.lineKind;
        const isUserTrialLine = effectiveKind === "user_trial";
        const parentAlreadyContainsLine = nodeContainsLineRef(args.parentNode, resolvedLineId);
        const isFirstStep = entry.node.step === 1;
        const label =
          isUserTrialLine && !parentAlreadyContainsLine
            ? isFirstStep
              ? entry.node.label ??
                primaryLineRef?.label ??
                resolvedMeta?.label ??
                props.yourLineText
              : primaryLineRef?.label ?? resolvedMeta?.label ?? props.yourLineText
            : null;
        return createElement("span", { "data-part": "line",
            key: `line-${notationPath(entry.node)}`,
            className:
              isUserTrialLine && !parentAlreadyContainsLine
                ? "quick-play-user-line"
                : undefined,
            "data-variation-line-id": entry.node.lineId,
            "data-variation-container-id": entry.node.lineId,
          },
          createElement("span", { "data-part": "branch", key: "branch" }),
          label ? renderComment(label, "line-label", "quick-play-line-label") : null,
          renderSidelineNodes([entry], lineArgs),
          null,
        );
      }),
    );
  };

  const renderSidelineNodes = (entries: RenderEntry[], args: RenderArgs): ReactNode[] => {
    const [child, ...siblings] = entries;
    if (!child) return [];

    const node = child.node;
    const key = notationPath(node);
    const out: ReactNode[] = [renderMove(child, args, `move-${key}`)];

    if (args.parenthetical) {
      const siblingLines = renderLines(siblings, args, `siblings-inline-${key}`);
      if (siblingLines) out.push(siblingLines);
    }

    const children = makeEntries(node);
    const nextArgs = childArgs(child, false);
    if (children.length) {
      if (node.children.length < 2 || nextArgs.parenthetical) {
        out.push(...renderSidelineNodes(children, nextArgs));
      } else {
        const nestedLines = renderLines(children, nextArgs, `children-${key}`);
        if (nestedLines) out.push(nestedLines);
      }
    }

    if (!args.parenthetical) {
      const siblingLines = renderLines(siblings, args, `siblings-${key}`);
      if (siblingLines) out.push(siblingLines);
    }

    return out;
  };

  const renderColumnNodes = (entries: RenderEntry[], args: RenderArgs): ReactNode[] => {
    const [child, ...siblings] = entries;
    if (!child) return [];

    const node = child.node;
    const key = notationPath(node);
    const out: ReactNode[] = [];
    const isWhite = isWhitePly(child.ply);
    if (isWhite) out.push(createElement("span", { "data-part": "index", key: `index-${key}` }, moveNumberForPly(child.ply)));

    out.push(renderMove(child, args, `move-${key}`));

    const annotation = props.annotationsByPly.get(node.ply)?.trim();
    const siblingLines = renderLines(siblings, args, `siblings-${key}`);
    const children = makeEntries(node);
    const mainlineChildren =
      children[0]?.node.kind === "mainline" ? children : [];
    const childVariationLines =
      children.length > 0 && children[0]?.node.kind !== "mainline"
        ? renderLines(children, childArgs(child, true), `child-variations-${key}`)
        : null;
    const hasInterrupt = Boolean(annotation) || Boolean(siblingLines);
    const hasAnyInterrupt = hasInterrupt || Boolean(childVariationLines);

    if (hasAnyInterrupt) {
      if (isWhite && mainlineChildren.length) {
        out.push(createElement("span", { "data-part": "move", key: `empty-black-${key}`, className: "empty", "aria-hidden": true }, "..."));
      }
      out.push(
        createElement("span", { "data-part": "interrupt", key: `interrupt-${key}` },
          annotation ? renderComment(annotation, `comment-${key}`) : null,
          siblingLines,
          childVariationLines,
          !siblingLines && !childVariationLines && mainlineChildren.length
            ? createElement("span", { "data-part": "lines", key: "empty-lines", className: "single" })
            : null,
          props.hasAnswerSegment && node.kind === "mainline" && node.ply === props.highlightEndPly
            ? renderComment(props.targetLineEndsHereText, "target-end", "quick-play-target-end")
            : null,
        ),
      );
      if (isWhite && mainlineChildren.length) {
        out.push(createElement("span", { "data-part": "index", key: `repeat-index-${key}` }, moveNumberForPly(child.ply)));
        out.push(createElement("span", { "data-part": "move", key: `empty-white-${key}`, className: "empty", "aria-hidden": true }, "..."));
      }
    } else if (
      props.hasAnswerSegment &&
      node.kind === "mainline" &&
      node.ply === props.highlightEndPly
    ) {
      out.push(
        createElement("span", { "data-part": "interrupt", key: `target-end-${key}` },
          renderComment(props.targetLineEndsHereText, "target-end", "quick-play-target-end"),
        ),
      );
    }

    out.push(...renderColumnNodes(mainlineChildren, childArgs(child, true)));
    return out;
  };

  return (
    <div
      ref={props.revealNotationRef}
      className="quick-play-notation-tview analysis-notation-tview min-h-0 flex-1 overflow-y-auto pr-1 text-sm"
    >
      {createElement(
        "div",
        { className: "tview2 tview2-column" },
        renderColumnNodes(makeEntries(root), {
          isMainline: true,
          parentNode: root,
          parenthetical: false,
        }),
      )}
    </div>
  );
}
