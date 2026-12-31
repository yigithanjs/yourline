import React, { createRef } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickPlayRevealNotation } from "@/components/quick-play/quick-play-reveal-notation";

describe("quick-play-reveal-notation", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
  });

  it("renders mainline, annotation, and Lichess-style variation actions", () => {
    const onDeleteBranchLine = vi.fn();
    const onOpenVariationMove = vi.fn();
    const onFullGameJump = vi.fn();

    act(() => {
      root.render(
        <QuickPlayRevealNotation
          revealNotationRef={createRef<HTMLDivElement>()}
          firstHighlightedMoveRef={createRef<HTMLElement>()}
          mainlineMoves={[
            { san: "e4", from: "e2", to: "e4" },
            { san: "e5", from: "e7", to: "e5" },
            { san: "Nf3", from: "g1", to: "f3" },
          ]}
          variationsByAnchorPly={{
            2: [
              {
                anchor: { section: "fullgame", ply: 2 },
                id: "line-1",
                moves: [
                  { san: "Bc4", from: "f1", to: "c4" },
                  { san: "Nc6", from: "b8", to: "c6" },
                ],
                cursor: 1,
                kind: "user_trial",
                label: "Your line",
                moveQuality: ["yellow", "neutral"],
              },
            ],
          }}
          annotationsByPly={new Map([[2, "Strong central control."]])}
          branchMode
          branchAnchor={{ section: "fullgame", ply: 2 }}
          branchLineId="line-1"
          branchCursor={1}
          fullGameCursor={1}
          hasAnswerSegment
          highlightStartPly={1}
          highlightEndPly={2}
          yourLineText="Your line"
          stepText="Step"
          targetLineEndsHereText="Target line ends here"
          onDeleteBranchLine={onDeleteBranchLine}
          onOpenVariationMove={onOpenVariationMove}
          getUserTrialMoveQualityClass={() => "quality-class"}
          onFullGameJump={onFullGameJump}
        />,
      );
    });

    expect(host.querySelector(".tview2.tview2-column")).not.toBeNull();
    expect(host.textContent).toContain("e4");
    expect(host.textContent).toContain("Strong central control.");
    expect(host.textContent).toContain("Target line ends here");
    expect(host.textContent).toContain("Your line");
    expect(host.innerHTML).toContain("<span data-part=\"interrupt\">");
    expect(host.innerHTML).toContain("<span data-part=\"lines\"");
    expect(host.innerHTML).toContain("<span data-part=\"branch\"></span>");

    const e4Move = host.querySelector('[data-ply="1"]');
    const variationMove = host.querySelector('[data-variation-step="1"]');

    act(() => {
      e4Move?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      variationMove?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onFullGameJump).toHaveBeenCalledWith(1);
    expect(onOpenVariationMove).toHaveBeenCalledWith(
      { section: "fullgame", ply: 2 },
      "line-1",
      1,
    );
    expect(onDeleteBranchLine).not.toHaveBeenCalled();
  });

  it("renders nothing for an empty notation list", () => {
    act(() => {
      root.render(
        <QuickPlayRevealNotation
          revealNotationRef={createRef<HTMLDivElement>()}
          firstHighlightedMoveRef={createRef<HTMLElement>()}
          mainlineMoves={[]}
          variationsByAnchorPly={{}}
          annotationsByPly={new Map()}
          branchMode={false}
          branchAnchor={null}
          branchLineId={null}
          branchCursor={0}
          fullGameCursor={0}
          hasAnswerSegment={false}
          highlightStartPly={0}
          highlightEndPly={0}
          yourLineText="Your line"
          stepText="Step"
          targetLineEndsHereText="Target line ends here"
          onDeleteBranchLine={() => undefined}
          onOpenVariationMove={() => undefined}
          getUserTrialMoveQualityClass={() => ""}
          onFullGameJump={() => undefined}
        />,
      );
    });

    expect(host.textContent).toBe("");
  });

  it("does not repeat the Your line label when user-line continuations branch", () => {
    act(() => {
      root.render(
        <QuickPlayRevealNotation
          revealNotationRef={createRef<HTMLDivElement>()}
          firstHighlightedMoveRef={createRef<HTMLElement>()}
          mainlineMoves={[
            { san: "e4", from: "e2", to: "e4" },
            { san: "e5", from: "e7", to: "e5" },
          ]}
          variationsByAnchorPly={{
            2: [
              {
                anchor: { section: "fullgame", ply: 2 },
                id: "user-line",
                moves: [
                  { san: "Bc4", from: "f1", to: "c4" },
                  { san: "Nc6", from: "b8", to: "c6" },
                  { san: "Bb5", from: "c4", to: "b5" },
                ],
                cursor: 3,
                kind: "user_trial",
                label: "Your line",
              },
              {
                anchor: { section: "fullgame", ply: 2 },
                id: "analysis-line",
                moves: [
                  { san: "Bc4", from: "f1", to: "c4" },
                  { san: "d6", from: "d7", to: "d6" },
                ],
                cursor: 2,
                kind: "analysis",
              },
            ],
          }}
          annotationsByPly={new Map()}
          branchMode
          branchAnchor={{ section: "fullgame", ply: 2 }}
          branchLineId="user-line"
          branchCursor={2}
          fullGameCursor={2}
          hasAnswerSegment={false}
          highlightStartPly={0}
          highlightEndPly={0}
          yourLineText="Your line"
          stepText="Step"
          targetLineEndsHereText="Target line ends here"
          onDeleteBranchLine={() => undefined}
          onOpenVariationMove={() => undefined}
          getUserTrialMoveQualityClass={() => ""}
          onFullGameJump={() => undefined}
        />,
      );
    });

    expect(host.querySelectorAll(".quick-play-line-label")).toHaveLength(1);
    expect(host.querySelectorAll(".quick-play-user-line")).toHaveLength(1);
  });

  it("marks a shared visible variation move active for the current line id", () => {
    const onOpenVariationMove = vi.fn();

    act(() => {
      root.render(
        <QuickPlayRevealNotation
          revealNotationRef={createRef<HTMLDivElement>()}
          firstHighlightedMoveRef={createRef<HTMLElement>()}
          mainlineMoves={[
            { san: "e4", from: "e2", to: "e4" },
            { san: "e5", from: "e7", to: "e5" },
          ]}
          variationsByAnchorPly={{
            2: [
              {
                anchor: { section: "fullgame", ply: 2 },
                id: "user-line",
                moves: [
                  { san: "Bc4", from: "f1", to: "c4" },
                  { san: "Nc6", from: "b8", to: "c6" },
                ],
                cursor: 2,
                kind: "user_trial",
                label: "Your line",
              },
              {
                anchor: { section: "fullgame", ply: 2 },
                id: "analysis-line",
                moves: [
                  { san: "Bc4", from: "f1", to: "c4" },
                  { san: "d6", from: "d7", to: "d6" },
                ],
                cursor: 1,
                kind: "analysis",
              },
            ],
          }}
          annotationsByPly={new Map()}
          branchMode
          branchAnchor={{ section: "fullgame", ply: 2 }}
          branchLineId="analysis-line"
          branchCursor={1}
          fullGameCursor={2}
          hasAnswerSegment={false}
          highlightStartPly={0}
          highlightEndPly={0}
          yourLineText="Your line"
          stepText="Step"
          targetLineEndsHereText="Target line ends here"
          onDeleteBranchLine={() => undefined}
          onOpenVariationMove={onOpenVariationMove}
          getUserTrialMoveQualityClass={() => ""}
          onFullGameJump={() => undefined}
        />,
      );
    });

    const sharedMove = host.querySelector<HTMLElement>(
      '[data-variation-line-id="analysis-line"][data-variation-step="1"]',
    );

    expect(sharedMove?.classList.contains("active")).toBe(true);

    act(() => {
      sharedMove?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onOpenVariationMove).toHaveBeenCalledWith(
      { section: "fullgame", ply: 2 },
      "analysis-line",
      1,
    );
  });

  it("keeps Crazyhouse drops with different pieces as separate moves", () => {
    act(() => {
      root.render(
        <QuickPlayRevealNotation
          revealNotationRef={createRef<HTMLDivElement>()}
          firstHighlightedMoveRef={createRef<HTMLElement>()}
          mainlineMoves={[
            { san: "Q@g8+", to: "g8" },
            { san: "N@f8", to: "f8" },
            { san: "e5", from: "e4", to: "e5" },
          ]}
          variationsByAnchorPly={{
            0: [
              {
                anchor: { section: "fullgame", ply: 0 },
                id: "user-line",
                moves: [
                  { san: "R@g8+", to: "g8" },
                  { san: "B@f8", to: "f8" },
                  { san: "Bb2", from: "c1", to: "b2" },
                ],
                cursor: 3,
                kind: "user_trial",
                label: "Your line",
              },
            ],
          }}
          annotationsByPly={new Map()}
          branchMode={false}
          branchAnchor={null}
          branchLineId={null}
          branchCursor={0}
          fullGameCursor={0}
          hasAnswerSegment={false}
          highlightStartPly={0}
          highlightEndPly={0}
          yourLineText="Your line"
          stepText="Step"
          targetLineEndsHereText="Target line ends here"
          onDeleteBranchLine={() => undefined}
          onOpenVariationMove={() => undefined}
          getUserTrialMoveQualityClass={() => ""}
          onFullGameJump={() => undefined}
        />,
      );
    });

    expect(host.textContent).toContain("R@g8+");
    expect(host.textContent).toContain("B@f8");
    expect(host.textContent).toContain("Bb2");
    expect(host.querySelectorAll(".quick-play-user-line")).toHaveLength(1);
  });
});
