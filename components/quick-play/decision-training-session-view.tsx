"use client";

import { useEffect, type ComponentProps, type ReactNode, type RefObject } from "react";

import { QuickPlayBoardStage } from "@/components/quick-play/quick-play-board-stage";
import { QuickPlayBoardToolbar } from "@/components/quick-play/quick-play-board-toolbar";
import { QuickPlayRevealControls } from "@/components/quick-play/quick-play-reveal-controls";
import { QuickPlaySessionHeader } from "@/components/quick-play/quick-play-session-header";
import { QuickPlaySidePanelShell } from "@/components/quick-play/quick-play-side-panel-shell";
import { chessBoardLayout } from "@/lib/chess-board-layout";

type DecisionTrainingSessionViewProps = {
  afterWorkspace?: ReactNode;
  beforeWorkspace?: ReactNode;
  boardStage: ComponentProps<typeof QuickPlayBoardStage>;
  boardToolbar: ComponentProps<typeof QuickPlayBoardToolbar>;
  header: ComponentProps<typeof QuickPlaySessionHeader>;
  mobileRevealControls?: ComponentProps<typeof QuickPlayRevealControls> | null;
  phase: ComponentProps<typeof QuickPlaySidePanelShell>["phase"];
  playContent: ReactNode;
  revealContent: ReactNode;
  sidePanelRef: RefObject<HTMLElement | null>;
  summaryContent: ReactNode;
};

export function DecisionTrainingSessionView(props: DecisionTrainingSessionViewProps) {
  useEffect(() => {
    const boardCard = props.boardStage.boardShellRef.current;
    const sidePanel = props.sidePanelRef.current;
    if (!boardCard || !sidePanel) return;

    const desktopQuery = window.matchMedia("(min-width: 1280px)");
    const syncHeight = () => {
      sidePanel.style.height = desktopQuery.matches
        ? `${Math.round(boardCard.getBoundingClientRect().height)}px`
        : "";
    };
    const observer = new ResizeObserver(syncHeight);
    observer.observe(boardCard);
    desktopQuery.addEventListener("change", syncHeight);
    syncHeight();

    return () => {
      observer.disconnect();
      desktopQuery.removeEventListener("change", syncHeight);
      sidePanel.style.height = "";
    };
  }, [props.boardStage.boardShellRef, props.sidePanelRef]);

  return (
    <div className={`${chessBoardLayout.workspaceMaxWidth} ${chessBoardLayout.fixedMobileFooterPadding}`}>
      {props.beforeWorkspace}
      <QuickPlaySessionHeader {...props.header} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0">
          <div className="w-full">
            <QuickPlayBoardStage {...props.boardStage} />
            <QuickPlayBoardToolbar {...props.boardToolbar} />
          </div>
        </section>
        <QuickPlaySidePanelShell
          sidePanelRef={props.sidePanelRef}
          phase={props.phase}
          playContent={props.playContent}
          summaryContent={props.summaryContent}
          revealContent={props.revealContent}
        />
      </div>
      {props.mobileRevealControls ? <QuickPlayRevealControls mobile {...props.mobileRevealControls} /> : null}
      {props.afterWorkspace}
    </div>
  );
}
