"use client";

import type { RefObject } from "react";
import { ChevronDown } from "lucide-react";

import type { QuickPlayLegendEntry } from "@/lib/quick-play-copy";

type QuickPlaySaveScope = "position" | "full_game";

type QuickPlaySaveMenuPosition = {
  top: number;
  left: number;
  width: number;
};

type QuickPlayBoardToolbarProps = {
  boardLegendEntries: [QuickPlayLegendEntry, QuickPlayLegendEntry];
  revealMode: boolean;
  saveMenuRef: RefObject<HTMLDivElement | null>;
  saveMenuPanelRef: RefObject<HTMLDivElement | null>;
  saveSnapshotPending: boolean;
  onSaveRevealToAnalysis: () => void;
  saveScope: QuickPlaySaveScope;
  onToggleSaveMenu: () => void;
  saveMenuOpen: boolean;
  saveMenuPosition: QuickPlaySaveMenuPosition | null;
  onSelectSaveScope: (scope: QuickPlaySaveScope) => void;
  savingText: string;
  savePositionShortText: string;
  saveFullGameShortText: string;
  saveStartPositionText: string;
  saveFullGameText: string;
  openSaveOptionsText: string;
  saveOptionStartPositionText: string;
  saveOptionFullGameText: string;
  onFlipBoard: () => void;
  boardFlipped: boolean;
  normalBoardText: string;
  flipBoardText: string;
  showSaveControls?: boolean;
};

function LegendSwatch({ entry }: { entry: QuickPlayLegendEntry }) {
  return (
    <span className="flex items-center gap-2">
      <span
        className={`h-3 w-3 rounded-[2px] border border-white/20 ${
          entry.color === "white" ? "bg-white" : "bg-[#1f1f1f]"
        }`}
      />
      {entry.label}
    </span>
  );
}

export function QuickPlayBoardToolbar(props: QuickPlayBoardToolbarProps) {
  return (
    <div data-board-toolbar className="mt-3 flex flex-col gap-2 text-sm text-white/70 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <LegendSwatch entry={props.boardLegendEntries[0]} />
        <LegendSwatch entry={props.boardLegendEntries[1]} />
      </div>
      <div className="flex w-full items-center gap-2 sm:w-auto sm:justify-end">
        {props.revealMode && props.showSaveControls !== false && (
          <div ref={props.saveMenuRef} className="relative min-w-0 flex-1 sm:flex-none">
            <div className="flex items-center overflow-hidden rounded-md border border-white/10">
              <button
                type="button"
                disabled={props.saveSnapshotPending}
                onClick={props.onSaveRevealToAnalysis}
                className="min-w-0 flex-1 truncate px-2 py-1 text-left text-[11px] hover:bg-white/5 disabled:cursor-default disabled:opacity-60"
              >
                <span className="sm:hidden">
                  {props.saveSnapshotPending
                    ? props.savingText
                    : props.saveScope === "position"
                      ? props.savePositionShortText
                      : props.saveFullGameShortText}
                </span>
                <span className="hidden sm:inline">
                  {props.saveSnapshotPending
                    ? props.savingText
                    : props.saveScope === "position"
                      ? props.saveStartPositionText
                      : props.saveFullGameText}
                </span>
              </button>
              <button
                type="button"
                disabled={props.saveSnapshotPending}
                aria-label={props.openSaveOptionsText}
                onClick={props.onToggleSaveMenu}
                className="flex h-full items-center justify-center border-l border-white/10 px-1.5 text-white/70 hover:bg-white/5 hover:text-white disabled:cursor-default disabled:opacity-60"
              >
                <ChevronDown size={14} />
              </button>
            </div>
            {props.saveMenuOpen && props.saveMenuPosition && (
              <div
                ref={props.saveMenuPanelRef}
                className="fixed z-[100] rounded-md border border-white/15 bg-club-panel p-1 shadow-xl"
                style={{
                  top: props.saveMenuPosition.top,
                  left: props.saveMenuPosition.left,
                  width: props.saveMenuPosition.width,
                }}
              >
                <button
                  type="button"
                  disabled={props.saveSnapshotPending}
                  onClick={() => props.onSelectSaveScope("position")}
                  className="w-full rounded px-2 py-1.5 text-left text-[11px] text-white/85 hover:bg-white/5 disabled:cursor-default disabled:opacity-60"
                >
                  {props.saveOptionStartPositionText}
                </button>
                <button
                  type="button"
                  disabled={props.saveSnapshotPending}
                  onClick={() => props.onSelectSaveScope("full_game")}
                  className="w-full rounded px-2 py-1.5 text-left text-[11px] text-white/85 hover:bg-white/5 disabled:cursor-default disabled:opacity-60"
                >
                  {props.saveOptionFullGameText}
                </button>
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={props.onFlipBoard}
          className="shrink-0 whitespace-nowrap rounded-md border border-white/10 px-2 py-1 text-[11px] hover:bg-white/5"
        >
          {props.boardFlipped ? props.normalBoardText : props.flipBoardText}
        </button>
      </div>
    </div>
  );
}
