"use client";

import {
  createElement,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { nagSymbols } from "@/lib/analysis-board-pgn";
import { studyComment } from "@/lib/pgn-display";
import type { ComputerReviewEntry } from "@/lib/analysis-board-storage";
import {
  analysisBoardMainAnnotationKey,
  analysisBoardMoveIndexLabel,
  analysisBoardMoveNumberForPly,
  analysisBoardPlyIsWhite,
  analysisBoardVariationAnnotationKey,
  type AnalysisBoardNotationNode,
  type AnalysisBoardNotationTree,
} from "@/lib/analysis-board-notation";
import {
  annotationSeverityClass,
  notationSeverityClass,
} from "@/lib/analysis-board-review";

export type AnalysisBoardNotationLabels = {
  cancel: string;
  analysisComplete: string;
  dismiss: string;
  analyzingProgress: string;
  moveProgress: string;
  elapsed: string;
  eta: string;
  returnToMainline: string;
  noMovesYet: string;
  rightClickToAnnotate: string;
};

export type AnalysisBoardNotationCursor =
  | { kind: "mainline"; ply: number }
  | { kind: "variation"; anchorPly: number; lineId: string; step: number };

type AnalysisBoardReviewProgress = {
  total: number;
  completed: number;
  currentPly: number;
  startedAt: number;
  etaMs: number | null;
};

type AnalysisBoardNotationPanelProps = {
  labels: AnalysisBoardNotationLabels;
  notationTree: AnalysisBoardNotationTree;
  notationScrollRef: RefObject<HTMLDivElement | null>;
  practiceRange?: [number,number];
  cursor: AnalysisBoardNotationCursor;
  computerReviewByPly: Record<string, ComputerReviewEntry>;
  annotations: Record<string, string>;
  totalMainlineMoves: number;
  computerReviewRunning: boolean;
  computerReviewProgress: AnalysisBoardReviewProgress | null;
  computerReviewPercent: number;
  hasComputerReview: boolean;
  hideAnalysisCompleteBadge: boolean;
  onCancelComputerReview: () => void;
  onDismissAnalysisComplete: () => void;
  onOpenVariationMove: (
    anchorPly: number,
    lineId: string,
    step: number,
  ) => void;
  onOpenMainlineMove: (ply: number) => void;
  onOpenAnnotationPrompt: (key: string) => void;
};

type RenderEntry = {
  node: AnalysisBoardNotationNode;
  ply: number;
};

type RenderArgs = {
  isMainline: boolean;
  parentNode: { children: AnalysisBoardNotationNode[] };
  parenthetical: boolean;
};

function formatDuration(ms: number | null): string {
  if (ms === null) return "--:--";
  const safe = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function notationPath(node: AnalysisBoardNotationNode): string {
  if (node.kind === "mainline") return `main.${node.mainlinePly ?? node.ply}`;
  return `var.${node.anchorPly ?? 0}.${node.lineId ?? ""}.${node.step ?? 0}`;
}

function hasBranching(
  node: AnalysisBoardNotationNode | undefined,
  depth: number,
): boolean {
  if (!node) return false;
  if (depth <= 0) return true;
  if (node.children.length > 1) return true;
  return !!node.children[0] && hasBranching(node.children[0], depth - 1);
}

function shouldRenderParenthetical(node: {
  children: AnalysisBoardNotationNode[];
}): boolean {
  const [, second, third] = node.children;
  return !third && !!second && !hasBranching(second, 6);
}

export function AnalysisBoardNotationPanel({
  labels,
  notationTree,
  notationScrollRef,
  cursor,
  practiceRange,
  computerReviewByPly,
  annotations,
  totalMainlineMoves,
  computerReviewRunning,
  computerReviewProgress,
  computerReviewPercent,
  hasComputerReview,
  hideAnalysisCompleteBadge,
  onCancelComputerReview,
  onDismissAnalysisComplete,
  onOpenVariationMove,
  onOpenMainlineMove,
  onOpenAnnotationPrompt,
}: AnalysisBoardNotationPanelProps) {
  const makeEntries = (parent: {
    children: AnalysisBoardNotationNode[];
  }): RenderEntry[] => parent.children.map((node) => ({ node, ply: node.ply }));

  const moveComment = (node: AnalysisBoardNotationNode): string => {
    const key =
      node.kind === "mainline"
        ? analysisBoardMainAnnotationKey(node.mainlinePly ?? node.ply)
        : analysisBoardVariationAnnotationKey(
            node.lineId ?? "",
            node.step ?? 0,
          );
    return studyComment(annotations[key] ?? "").text;
  };

  const commentNode = (
    text: string,
    key: string,
    anchorPly: number,
    review: ComputerReviewEntry | null,
  ): ReactNode =>
    createElement(
      "span",
      {
        "data-part": "comment",
        key,
        className: annotationSeverityClass(review?.label ?? null, text),
        "data-notation-anchor": anchorPly,
      },
      text,
    );

  const inPractice = (ply:number) => practiceRange && ply>=practiceRange[0] && ply<=practiceRange[1];
  const topLevelIndexNode = (ply: number, key: string): ReactNode =>
    createElement(
      "span",
      { "data-part": "index", key, "data-practice": inPractice(ply) || (analysisBoardPlyIsWhite(ply,notationTree) && inPractice(ply+1)) || undefined },
      analysisBoardMoveNumberForPly(ply, notationTree),
    );

  const emptyMoveNode = (key: string): ReactNode =>
    createElement(
      "span",
      { "data-part": "move", key, className: "empty", "aria-hidden": true },
      "...",
    );

  const isNodeActive = (node: AnalysisBoardNotationNode): boolean => {
    if (node.kind === "mainline") {
      const mainlinePly = node.mainlinePly ?? node.ply;
      return (
        (cursor.kind === "mainline" && cursor.ply === mainlinePly) ||
        (cursor.kind === "variation" &&
          cursor.step <= 0 &&
          cursor.anchorPly === mainlinePly)
      );
    }
    return (
      cursor.kind === "variation" &&
      cursor.anchorPly === node.anchorPly &&
      (cursor.lineId === node.lineId ||
        !!node.lineIds?.includes(cursor.lineId)) &&
      cursor.step === node.step
    );
  };

  const openNode = (node: AnalysisBoardNotationNode) => {
    if (node.kind === "mainline") {
      onOpenMainlineMove(node.mainlinePly ?? node.ply);
      return;
    }
    if (node.anchorPly === undefined || !node.lineId || node.step === undefined)
      return;
    const id =
      cursor.kind === "variation" && node.lineIds?.includes(cursor.lineId)
        ? cursor.lineId
        : node.lineId;
    onOpenVariationMove(node.anchorPly, id, node.step);
  };

  const annotationKeyForNode = (node: AnalysisBoardNotationNode): string =>
    node.kind === "mainline"
      ? analysisBoardMainAnnotationKey(node.mainlinePly ?? node.ply)
      : analysisBoardVariationAnnotationKey(node.lineId ?? "", node.step ?? 0);

  const renderMove = (
    entry: RenderEntry,
    args: RenderArgs,
    key: string,
  ): ReactNode => {
    const node = entry.node;
    const active = isNodeActive(node);
    const withIndex =
      !args.isMainline &&
      (analysisBoardPlyIsWhite(entry.ply, notationTree) ||
        (args.parentNode.children.length > 1 &&
          (!args.parenthetical || args.parentNode.children[0] !== node)));
    const review =
      node.kind === "mainline"
        ? (computerReviewByPly[String(node.mainlinePly ?? node.ply)] ?? null)
        : null;
    const severityClass = notationSeverityClass(review?.label ?? null, active);
    const className = [active ? "active" : "", severityClass ?? ""]
      .filter(Boolean)
      .join(" ");

    return createElement(
      "button",
      {
        "data-part": "move",
        type: "button",
        key,
        className: className || undefined,
        "data-practice": node.kind==="mainline" && inPractice(node.mainlinePly??node.ply) || undefined,
        "data-student": node.student || undefined,
        "data-path": notationPath(node),
        "aria-current": active ? "step" : undefined,
        tabIndex: 0,
        onClick: () => openNode(node),
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          event.preventDefault();
          onOpenAnnotationPrompt(annotationKeyForNode(node));
        },
        "data-notation-active": active ? "true" : undefined,
        "data-notation-anchor": node.ply,
        title: labels.rightClickToAnnotate,
      },
      withIndex
        ? createElement(
            "span",
            { "data-part": "index", key: "index" },
            analysisBoardMoveIndexLabel(entry.ply, notationTree),
          )
        : null,
      createElement("span", { "data-part": "san", key: "san" }, node.san, node.nags?.map(n => nagSymbols[n] ?? " $"+n).join("")),
    );
  };

  const childArgs = (entry: RenderEntry, isMainline: boolean): RenderArgs => ({
    isMainline,
    parentNode: entry.node,
    parenthetical: isMainline ? false : shouldRenderParenthetical(entry.node),
  });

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
      return createElement(
        "span",
        { "data-part": "inline", key },
        renderSidelineNodes(entries, lineArgs),
      );
    }

    return createElement(
      "span",
      {
        "data-part": "lines",
        key,
        className: entries.length === 1 ? "single" : undefined,
      },
      entries.map((entry) =>
        createElement(
          "span",
          { "data-part": "line", key: `line-${notationPath(entry.node)}` },
          createElement("span", { "data-part": "branch", key: "branch" }),
          entry.node.student && entry.node.step === 1 ? (
            <span className="studentLabel">Your line</span>
          ) : null,
          renderSidelineNodes([entry], lineArgs),
        ),
      ),
    );
  };

  const renderSidelineNodes = (
    entries: RenderEntry[],
    args: RenderArgs,
  ): ReactNode[] => {
    const [child, ...siblings] = entries;
    if (!child) return [];

    const node = child.node;
    const key = notationPath(node);
    const out: ReactNode[] = [renderMove(child, args, `move-${key}`)];
    const comment = moveComment(node);
    if (comment) {
      out.push(
        commentNode(
          comment,
          `comment-${key}`,
          node.ply,
          node.kind === "mainline"
            ? (computerReviewByPly[String(node.mainlinePly ?? node.ply)] ??
                null)
            : null,
        ),
      );
    }

    if (args.parenthetical) {
      const siblingLines = renderLines(
        siblings,
        args,
        `siblings-inline-${key}`,
      );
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

  const renderColumnNodes = (
    entries: RenderEntry[],
    args: RenderArgs,
  ): ReactNode[] => {
    const [child, ...siblings] = entries;
    if (!child) return [];

    const node = child.node;
    const key = notationPath(node);
    const out: ReactNode[] = [];
    const isWhite = analysisBoardPlyIsWhite(child.ply, notationTree);
    const comment = moveComment(node);
    const trailingComments = comment
      ? [
          commentNode(
            comment,
            `comment-${key}`,
            node.ply,
            computerReviewByPly[String(node.mainlinePly ?? node.ply)] ?? null,
          ),
        ]
      : [];

    if (isWhite) {
      out.push(topLevelIndexNode(child.ply, `index-${key}`));
    }
    out.push(renderMove(child, args, `move-${key}`));

    if (siblings.length > 0 || trailingComments.length > 0) {
      if (isWhite) out.push(emptyMoveNode(`empty-before-${key}`));

      const interruptChildren: ReactNode[] = [...trailingComments];
      const variationLines = renderLines(siblings, args, `lines-${key}`);
      if (variationLines) interruptChildren.push(variationLines);
      else if (trailingComments.length && node.children.length > 0) {
        interruptChildren.push(
          createElement("span", {
            "data-part": "lines",
            key: `single-${key}`,
            className: "single",
          }),
        );
      }

      out.push(
        createElement(
          "span",
          { "data-part": "interrupt", key: `interrupt-${key}` },
          interruptChildren,
        ),
      );

      if (isWhite && node.children.length > 0) {
        out.push(topLevelIndexNode(child.ply, `index-repeat-${key}`));
        out.push(emptyMoveNode(`empty-after-${key}`));
      }
    }

    out.push(...renderColumnNodes(makeEntries(node), childArgs(child, true)));
    return out;
  };

  const rootEntries = makeEntries(notationTree.root);
  const body: ReactNode[] = [];
  if (notationTree.startTurn === "b" && rootEntries[0]) {
    body.push(topLevelIndexNode(rootEntries[0].ply, "root-black-index"));
    body.push(emptyMoveNode("root-black-empty"));
  }
  body.push(
    ...renderColumnNodes(rootEntries, {
      isMainline: true,
      parentNode: notationTree.root,
      parenthetical: false,
    }),
  );

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        {computerReviewRunning && (
          <button
            type="button"
            onClick={onCancelComputerReview}
            className="rounded-md border border-red-300/35 bg-red-500/12 px-2.5 py-1.5 text-[11px] text-red-100 hover:bg-red-500/18"
          >
            {labels.cancel}
          </button>
        )}
        {hasComputerReview &&
          !computerReviewRunning &&
          !hideAnalysisCompleteBadge && (
            <div className="relative rounded-md border border-club-300/30 bg-club-500/10 py-1.5 pl-2.5 pr-7 text-[11px] text-club-100/90">
              {labels.analysisComplete}
              <button
                type="button"
                onClick={onDismissAnalysisComplete}
                className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-sm text-club-100/80 hover:bg-club-400/20 hover:text-club-50"
                aria-label={labels.dismiss}
                title={labels.dismiss}
              >
                x
              </button>
            </div>
          )}
      </div>

      {computerReviewRunning && computerReviewProgress && (
        <div className="mb-3 rounded-md border border-white/12 bg-white/[0.03] p-2.5">
          <div className="flex items-center justify-between text-[11px] text-white/75">
            <span>
              {labels.analyzingProgress} {computerReviewProgress.completed}/
              {computerReviewProgress.total} positions
            </span>
            <span>{computerReviewPercent}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-club-400/80 transition-[width] duration-200"
              style={{ width: `${computerReviewPercent}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-white/60">
            <span>
              {labels.moveProgress}{" "}
              {Math.min(computerReviewProgress.currentPly, totalMainlineMoves)}/
              {totalMainlineMoves}
            </span>
            <span>
              {labels.elapsed}{" "}
              {formatDuration(Date.now() - computerReviewProgress.startedAt)} -{" "}
              {labels.eta} {formatDuration(computerReviewProgress.etaMs)}
            </span>
          </div>
        </div>
      )}


      {rootEntries.length === 0 ? (
        <div className="clubNotationEmpty">
          <svg
            viewBox="0 0 208 148"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <circle cx="104" cy="76" r="59" strokeOpacity=".28" />
            <circle cx="104" cy="76" r="52" strokeDasharray="1 8" />
            <path d="M104 7v14m0 111v12M34 76h14m112 0h14" />
            <path
              d="M68 107l39-39 30-26-19 34-50 31Z"
              fill="#b44d31"
              stroke="#b44d31"
            />
            <path d="M68 107l23-44 46-21Z" fill="currentColor" />
            <circle cx="104" cy="74" r="6" fill="#241f1b" />
            <path
              d="m26 29 3 10 8 3-8 3-3 9-3-9-8-3 8-3Zm153 62 2 8 6 2-6 2-2 8-2-8-6-2 6-2Z"
              fill="currentColor"
              stroke="none"
            />
          </svg>
          <span>{labels.noMovesYet}</span>
        </div>
      ) : (
        <div
          ref={notationScrollRef}
          className="analysis-notation-tview min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 text-sm"
        >
          {annotations["main:0"] && <div className="px-3 py-1 text-white/70">{studyComment(annotations["main:0"]).text}</div>}
          <div className="tview2 tview2-column">{body}</div>
        </div>
      )}
    </>
  );
}
