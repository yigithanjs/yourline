"use client";
import { TrainingAccount, useTrainingOwner } from "./training-account";
import { readActiveProgressionUser } from "@/lib/progression-cloud-sync-metadata";

import { TrainingEmpty as EmptyShell } from "./training-empty";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import { loadPositionsByIds } from "@/lib/api/positions-client";
import type { PositionRow } from "@/lib/position-row";
import { getPgnTrainingPositionsByIds } from "@/lib/pgn-training-storage";
import { loadDueReviewPack } from "@/lib/review-pack";
import { pullProgressionCloudToLocal } from "@/lib/progression-cloud-sync";
import { collectDueByMode } from "@/lib/training-spaced-repetition";
import {
  parseReviewDueRouteParams,
  resolveReviewDueSessionSource,
} from "@/lib/review-due-route";

type LoadState =
  | { status: "loading" }
  | { status: "empty"; dueCount: number; queuedCount: number }
  | { status: "error"; message: string }
  | { status: "ready"; dueCount: number; positions: PositionRow[] };

export function ReviewDueTrainClient() {
  const searchParams = useSearchParams();
  const { limit, mode } = parseReviewDueRouteParams(searchParams);
  return <TrainingAccount><ReviewSession key={mode + limit} mode={mode} limit={limit} /></TrainingAccount>;
}

function ReviewSession({ mode, limit }: Pick<ReturnType<typeof parseReviewDueRouteParams>, "mode" | "limit">) {
  const owner = useTrainingOwner();
  const reviewSessionSource = resolveReviewDueSessionSource(mode);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const load = async () => {
      try {
        // Local games remain usable during an outage. Never infer that a
        // missing source was removed or successfully reviewed.
        let offline = false;
        try {
          offline = !(await pullProgressionCloudToLocal()).reviewsAvailable;
        } catch {
          offline = true;
        }
        if (signal.aborted) return;
        if (readActiveProgressionUser() !== owner) throw new Error("Account changed. Please retry.");
        const ids = collectDueByMode(mode, 3000).map((item) => item.positionId);
        const ordered = await loadDueReviewPack({
          ids, limit, loadDatabase: (batch) => loadPositionsByIds(batch, signal), loadLocal: (batch) => getPgnTrainingPositionsByIds(batch, owner),
          cancelled: () => signal.aborted,
        });
        if (signal.aborted) return;
        if (readActiveProgressionUser() !== owner) throw new Error("Account changed. Please retry.");
        if (offline && !ids.length) throw new Error("Sync unavailable. Please retry.");
        if (!ordered.length) {
          setState({ status: "empty", dueCount: ids.length, queuedCount: ids.length });
          return;
        }

        const limited = ordered.slice(0, limit);

        setState({
          status: "ready",
          dueCount: ids.length,
          positions: limited,
        });
      } catch (error) {
        if (!signal.aborted) {
          setState({
            status: "error",
            message: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }
    };

    void load();

    return () => {
      controller.abort();
    };
  }, [limit, mode, attempt, owner]);

  if (state.status === "loading") {
    return (
      <div className="w-full flex items-center justify-center min-h-[400px]">
        <div className="text-white/60 text-sm">Loading review queue...</div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <EmptyShell
        title="Review load failed"
        retry={retry}
        body={`Could not load spaced-repetition positions: ${state.message}`}
      />
    );
  }

  if (state.status === "empty") {
    const title = "You’re caught up.";
    const body =
      state.queuedCount > 0
        ? "Your reviews are saved. Retry when connected or open the browser where you imported the games."
        : mode === "fixed"
          ? "You’re caught up on retention reviews."
          : "Your next position will appear here when it’s due.";
    return <EmptyShell retry={state.queuedCount ? retry : undefined} title={state.queuedCount ? "Positions temporarily unavailable" : title} body={body} />;
  }

  return (
    <QuickPlayClient
      positions={state.positions}
      sessionSource={reviewSessionSource}
    />
  );
}
