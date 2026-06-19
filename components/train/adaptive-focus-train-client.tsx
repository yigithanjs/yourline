"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import type { PositionRow } from "@/lib/position-row";
import type { PositionSearchResponse } from "@/lib/position-api-types";
import {
  buildOpeningFamilyFocusRecommendation,
  toFixPackRecommendation,
  type FocusRecommendation,
} from "@/lib/training-focus";
import { readTrainingFocus } from "@/lib/training-focus-storage";

type AdaptiveFocusTrainClientProps = {
  mode: "focus" | "fix_pack";
};

type LoadState =
  | { status: "loading" }
  | { status: "missing"; title: string; message: string }
  | { status: "empty"; recommendation: FocusRecommendation }
  | { status: "error"; message: string }
  | { status: "ready"; recommendation: FocusRecommendation; positions: PositionRow[] };

const DAY_MS = 24 * 60 * 60 * 1000;

function hashSeed(input: string): number {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(index);
    hash |= 0;
  }
  return (hash >>> 0) || 1;
}

function pickRandomPositions(positions: PositionRow[], count: number): PositionRow[] {
  const shuffled = [...positions];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

function dedupeById(positions: PositionRow[]): PositionRow[] {
  const seen = new Set<string>();
  const result: PositionRow[] = [];
  for (const position of positions) {
    if (seen.has(position.id)) continue;
    seen.add(position.id);
    result.push(position);
  }
  return result;
}

function pickMixedByMaster(
  positions: PositionRow[],
  count: number,
  seedMasters: string[] = [],
): PositionRow[] {
  if (count <= 0 || positions.length === 0) return [];
  const shuffled = pickRandomPositions(positions, positions.length);
  const usedMasters = new Set(seedMasters.map((name) => name.trim().toLowerCase()).filter(Boolean));
  const selected: PositionRow[] = [];
  const remaining: PositionRow[] = [];

  for (const position of shuffled) {
    const master = (position.master_name ?? "").trim().toLowerCase();
    if (!master || usedMasters.has(master)) {
      remaining.push(position);
      continue;
    }
    selected.push(position);
    usedMasters.add(master);
    if (selected.length >= count) return selected;
  }

  for (const position of remaining) {
    selected.push(position);
    if (selected.length >= count) break;
  }

  return selected;
}

async function fetchPositionsByFilters(
  filters: FocusRecommendation["filters"],
  targetCount: number,
  seed: number,
): Promise<PositionRow[]> {
  const response = await fetch("/api/positions/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filters, targetCount, seed }),
  });
  const payload = (await response.json().catch(() => null)) as PositionSearchResponse | null;
  if (!response.ok || !payload || "error" in payload) {
    throw new Error(payload && "error" in payload ? payload.error : "Could not load positions.");
  }
  return payload.positions;
}

function EmptyShell({
  title,
  body,
  primaryHref,
  primaryLabel,
}: {
  title: string;
  body: string;
  primaryHref: string;
  primaryLabel: string;
}) {
  return (
    <div className="max-w-3xl mx-auto rounded-xl border border-white/10 bg-[#141414] p-6 sm:p-8">
      <h1 className="text-white text-xl sm:text-2xl font-semibold mb-3">{title}</h1>
      <p className="text-white/70 text-sm sm:text-base mb-6">{body}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={primaryHref}
          className="inline-flex items-center justify-center rounded-md border border-emerald-300/20 bg-emerald-500/15 px-4 py-2 text-sm text-emerald-100 hover:bg-emerald-500/20"
        >
          {primaryLabel}
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-md border border-white/15 px-4 py-2 text-sm text-white/85 hover:bg-white/5"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

export function AdaptiveFocusTrainClient({ mode }: AdaptiveFocusTrainClientProps) {
  const searchParams = useSearchParams();
  const familySlug = useMemo(() => searchParams.get("family")?.trim().toLowerCase() ?? "", [searchParams]);
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setState({ status: "loading" });

        const stored = readTrainingFocus();
        const fallbackFromFamily =
          mode === "focus" && familySlug
            ? buildOpeningFamilyFocusRecommendation(familySlug, {
                setAccuracy: stored?.source.setAccuracy,
                completedPuzzles: stored?.source.completedPuzzles,
              })
            : null;

        const baseRecommendation = fallbackFromFamily ?? stored;

        if (!baseRecommendation) {
          if (cancelled) return;
          setState({
            status: "missing",
            title: mode === "fix_pack" ? "Fix pack unavailable" : "Focus set unavailable",
            message:
              "Complete a regular set first to generate your adaptive focus recommendation.",
          });
          return;
        }

        const recommendation = mode === "fix_pack"
          ? toFixPackRecommendation(baseRecommendation)
          : baseRecommendation;
        const daySeed = Math.floor(Date.now() / DAY_MS);
        const baseSeed = hashSeed(
          `${recommendation.dimension}:${recommendation.label}:${recommendation.targetCount}:${daySeed}`,
        );

        const normalized = await fetchPositionsByFilters(
          recommendation.filters,
          recommendation.targetCount,
          baseSeed,
        );
        let picked = pickMixedByMaster(normalized, recommendation.targetCount);

        if (mode === "fix_pack" && picked.length < recommendation.targetCount) {
          const relaxedFilters: FocusRecommendation["filters"] = {
            phase: recommendation.filters.phase,
            difficulty: recommendation.filters.difficulty,
          };
          const relaxed = await fetchPositionsByFilters(
            relaxedFilters,
            recommendation.targetCount,
            baseSeed ^ 0x85ebca6b,
          );
          const existingIds = new Set(picked.map((position) => position.id));
          const topUpPool = dedupeById(relaxed).filter((position) => !existingIds.has(position.id));
          const topUp = pickMixedByMaster(
            topUpPool,
            recommendation.targetCount - picked.length,
            picked.map((position) => position.master_name ?? ""),
          );
          picked = [...picked, ...topUp];
        }

        if (cancelled) return;

        if (picked.length === 0) {
          setState({ status: "empty", recommendation });
          return;
        }

        setState({ status: "ready", recommendation, positions: picked });
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "Unknown error";
        setState({ status: "error", message });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [mode, familySlug]);

  if (state.status === "loading") {
    return (
      <div className="w-full flex items-center justify-center min-h-[400px]">
        <div className="text-white/60 text-sm">Loading adaptive training...</div>
      </div>
    );
  }

  if (state.status === "missing") {
    return (
      <EmptyShell
        title={state.title}
        body={state.message}
        primaryHref="/train/quick-play"
        primaryLabel="Start Quick Play"
      />
    );
  }

  if (state.status === "error") {
    return (
      <EmptyShell
        title="Adaptive training error"
        body={`Could not load adaptive positions: ${state.message}`}
        primaryHref="/dashboard"
        primaryLabel="Back to dashboard"
      />
    );
  }

  if (state.status === "empty") {
    return (
      <EmptyShell
        title="No positions matched this plan"
        body={`${state.recommendation.label} currently has no matching positions in your dataset.`}
        primaryHref="/train/quick-play"
        primaryLabel="Start Quick Play"
      />
    );
  }

  const sourceSetId = mode === "fix_pack" ? "fix-pack" : `focus-${state.recommendation.dimension}`;
  const sourceSetTitle = mode === "fix_pack"
    ? `Fix Pack: ${state.recommendation.label}`
    : `Focus: ${state.recommendation.label}`;

  return (
    <QuickPlayClient
      positions={state.positions}
      sessionSource={{
        mode: "focus",
        setId: sourceSetId,
        setTitle: sourceSetTitle,
      }}
    />
  );
}
