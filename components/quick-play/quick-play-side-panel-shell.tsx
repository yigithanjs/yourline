"use client";

import type { ReactNode, RefObject } from "react";

import { chessBoardLayout } from "@/lib/chess-board-layout";

type QuickPlayPhase = "play" | "summary" | "reveal";

type QuickPlaySidePanelShellProps = {
  sidePanelRef: RefObject<HTMLElement | null>;
  phase: QuickPlayPhase;
  playContent: ReactNode;
  summaryContent: ReactNode;
  revealContent: ReactNode;
};

export function QuickPlaySidePanelShell(props: QuickPlaySidePanelShellProps) {
  return (
    <aside ref={props.sidePanelRef} data-quick-play-side-panel className="w-full">
      <div
        className={`${chessBoardLayout.sidePanelBase} ${chessBoardLayout.mobilePanelCap} h-full overflow-x-hidden overflow-y-auto !bg-[#12171d]`}
      >
        {props.phase === "play" ? props.playContent : null}
        {props.phase === "summary" ? props.summaryContent : null}
        {props.phase === "reveal" ? props.revealContent : null}
      </div>
    </aside>
  );
}
