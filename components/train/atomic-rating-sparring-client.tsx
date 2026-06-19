"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useModeBriefDisclosure } from "@/components/mode-brief";
import { AtomicRatingSparringSession } from "@/components/train/atomic-rating-sparring-session";
import { RatingSparringSetupView } from "@/components/train/rating-sparring-setup-view";
import type { AtomicRatingSparringGameMetadata } from "@/lib/atomic-rating-sparring";
import { readBrowserSessionUser } from "@/lib/browser-auth-session";
import {
  RATING_SPARRING_BUCKETS,
  resolveRatingSparringGoal,
} from "@/lib/rating-sparring-progress";
import { resolvePreferredRatingSparringSide } from "@/lib/rating-sparring-train-side";
import {
  createEmptyAtomicRatingSparringProgress,
  readAtomicRatingSparringProgress,
  type AtomicRatingSparringProgress,
} from "@/lib/variants/atomic-rating-sparring-progress";
import { syncVariantRatingSparringProgressWithCloud } from "@/lib/variants/variant-rating-sparring-cloud-progress";
import { useFairyStockfishPreload } from "@/lib/variants/use-fairy-stockfish-preload";
import {
  buildAtomicRatingSparringSet,
  type AtomicRatingSparringSet,
} from "@/lib/variants/atomic-rating-sparring-set";
import { ATOMIC_RATING_SPARRING_CONFIG } from "@/lib/variants/variant-rating-sparring-config";
import {
  deleteVariantRatingSparringSet,
  listRecentVariantRatingSparringSets,
  saveVariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-storage";

const ATOMIC_SELECTED_BUCKET_KEY = "yourline.ratingSparring.atomicSelectedBucket.v1";
const MAX_GAME_PREPARATION_ATTEMPTS = 4;

type AtomicSetupStatus = "idle" | "finding" | "ready" | "loading" | "error";

function isAtomicMetadata(value: unknown): value is AtomicRatingSparringGameMetadata {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    row.variant === "atomic" &&
    typeof row.sampledUsername === "string" &&
    typeof row.sampledBucket === "number" &&
    typeof row.sampledRating === "number" &&
    (row.trainSide === "white" || row.trainSide === "black") &&
    typeof row.white === "string" &&
    typeof row.black === "string" &&
    typeof row.whiteRating === "number" &&
    typeof row.blackRating === "number"
  );
}

function readStoredBucket(): number {
  try {
    const bucket = Number(window.localStorage.getItem(ATOMIC_SELECTED_BUCKET_KEY));
    return RATING_SPARRING_BUCKETS.includes(bucket) ? bucket : 1500;
  } catch {
    return 1500;
  }
}

export function AtomicRatingSparringClient() {
  const ratingBrief = useModeBriefDisclosure("Rating Sparring Atomic");
  const [bucket, setBucket] = useState(1500);
  const [trainAs, setTrainAs] = useState<"white" | "black">("white");
  const [pgn, setPgn] = useState("");
  const [game, setGame] = useState<AtomicRatingSparringGameMetadata | null>(null);
  const [preparedSet, setPreparedSet] = useState<AtomicRatingSparringSet | null>(null);
  const [activeSet, setActiveSet] = useState<AtomicRatingSparringSet | null>(null);
  const [recentSets, setRecentSets] = useState<AtomicRatingSparringSet[]>([]);
  const [status, setStatus] = useState<AtomicSetupStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [recentOpen, setRecentOpen] = useState(false);
  const [bucketHydrated, setBucketHydrated] = useState(false);
  const [progress, setProgress] = useState<AtomicRatingSparringProgress>(() =>
    createEmptyAtomicRatingSparringProgress(1500),
  );
  const busy = status === "finding" || status === "loading";
  const currentGoal = resolveRatingSparringGoal(progress.outplayed);
  const selectedProgress = useMemo(
    () => Math.min(100, Math.round((progress.outplayed / currentGoal) * 100)),
    [currentGoal, progress.outplayed],
  );
  useFairyStockfishPreload("atomic", Boolean(preparedSet || activeSet));

  useEffect(() => {
    let active = true;
    const storedBucket = readStoredBucket();
    setBucket(storedBucket);
    setProgress(readAtomicRatingSparringProgress(storedBucket));
    setBucketHydrated(true);
    void syncVariantRatingSparringProgressWithCloud("atomic").then(() => {
      if (!active) return;
      setProgress(readAtomicRatingSparringProgress(storedBucket));
    });
    return () => {
      active = false;
    };
  }, []);

  const loadRecentSets = useCallback(async () => {
    try {
      setRecentSets(await listRecentVariantRatingSparringSets<AtomicRatingSparringSet>("atomic", 12));
    } catch {
      setRecentSets([]);
    }
  }, []);

  useEffect(() => {
    void loadRecentSets();
  }, [loadRecentSets]);

  useEffect(() => {
    if (!bucketHydrated) return;
    setProgress(readAtomicRatingSparringProgress(bucket));
    try {
      window.localStorage.setItem(ATOMIC_SELECTED_BUCKET_KEY, String(bucket));
    } catch {
      // Best-effort preference.
    }
  }, [bucket, bucketHydrated]);

  const clearGame = useCallback(() => {
    setPgn("");
    setGame(null);
    setPreparedSet(null);
    setMessage(null);
    setStatus("idle");
  }, []);

  const prepareGame = useCallback((
    metadata: AtomicRatingSparringGameMetadata,
    sourcePgn: string,
    side: "white" | "black",
  ) => buildAtomicRatingSparringSet({
    metadata: { ...metadata, trainSide: side },
    pgn: sourcePgn,
  }), []);

  const fetchGame = useCallback(async () => {
    setStatus("finding");
    setMessage(null);
    setPgn("");
    setGame(null);
    setPreparedSet(null);
    try {
      for (let attempt = 0; attempt < MAX_GAME_PREPARATION_ATTEMPTS; attempt += 1) {
        const params = new URLSearchParams({ bucket: String(bucket), trainAs: "either" });
        const response = await fetch(`/api/lichess/rating-sparring/atomic?${params.toString()}`);
        const payload = (await response.json()) as {
          error?: unknown;
          metadata?: unknown;
          pgn?: unknown;
        };
        if (!response.ok) continue;
        if (typeof payload.pgn !== "string" || !payload.pgn.trim()) continue;
        if (!isAtomicMetadata(payload.metadata)) continue;
        try {
          const preferredSide = resolvePreferredRatingSparringSide(
            payload.metadata.result,
            payload.metadata.trainSide,
          );
          const set = await prepareGame(payload.metadata, payload.pgn, preferredSide);
          const metadata = { ...payload.metadata, trainSide: preferredSide };
          setPgn(payload.pgn);
          setGame(metadata);
          setPreparedSet(set);
          setTrainAs(preferredSide);
          setStatus("ready");
          return;
        } catch {
          // Try another recent game when this one cannot produce four legal moments.
        }
      }
      throw new Error("Could not find an Atomic game with 4 playable positions. Try again.");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not load an Atomic game.");
    }
  }, [bucket, prepareGame]);

  const changeTrainAs = useCallback(async (side: "white" | "black") => {
    setTrainAs(side);
    if (!game || !pgn) return;
    setStatus("finding");
    setMessage(null);
    setGame(null);
    setPreparedSet(null);
    try {
      const set = await prepareGame(game, pgn, side);
      setGame({ ...game, trainSide: side });
      setPreparedSet(set);
      setStatus("ready");
    } catch {
      setPgn("");
      setStatus("error");
      setMessage(`This game does not contain 4 playable ${side} Atomic positions. Get another game.`);
    }
  }, [game, pgn, prepareGame]);

  const startSession = useCallback(async () => {
    const user = await readBrowserSessionUser();
    if (!user) {
      window.location.href = `/auth/login?next=${encodeURIComponent("/train/rating-sparring/atomic")}`;
      return;
    }
    if (!game || !pgn || !preparedSet) {
      setMessage("Get an Atomic game first.");
      return;
    }
    setStatus("loading");
    setMessage(null);
    try {
      await saveVariantRatingSparringSet("atomic", preparedSet);
      setActiveSet(preparedSet);
      setStatus("ready");
      void loadRecentSets();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not save the Atomic set.");
    }
  }, [game, loadRecentSets, pgn, preparedSet]);

  if (activeSet) {
    return (
      <AtomicRatingSparringSession
        set={activeSet}
        initialProgress={progress}
        onExit={() => {
          setProgress(readAtomicRatingSparringProgress(bucket));
          setActiveSet(null);
          clearGame();
        }}
      />
    );
  }

  const progressTooltip = `Atomic ${bucket}: ${progress.outplayed} outplayed of ${currentGoal}.`;

  return (
    <RatingSparringSetupView
      activeVariant="atomic"
      briefDismissed={ratingBrief.dismissed}
      briefText="Pick a rating band, play your own lines from real Atomic games, and compare them with the original player."
      briefTitle="Atomic Rating Sparring"
      bucket={bucket}
      busy={busy}
      game={game}
      getGamePending={status === "finding"}
      message={message}
      onBucketChange={(nextBucket) => {
        setBucket(nextBucket);
        clearGame();
      }}
      onDismissBrief={ratingBrief.dismiss}
      onGetGame={() => void fetchGame()}
      onRestoreBrief={ratingBrief.restore}
      onStart={() => void startSession()}
      onToggleRecent={() => setRecentOpen((current) => !current)}
      onTrainAsChange={(side) => void changeTrainAs(side)}
      progressCurrent={progress.outplayed}
      progressGoal={currentGoal}
      progressPercent={selectedProgress}
      progressTooltip={progressTooltip}
      progressUnavailableText={ATOMIC_RATING_SPARRING_CONFIG.scoring.notice}
      recentContent={
        recentSets.length === 0 ? (
          <p className="text-sm text-white/55">No saved Atomic sets yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {recentSets.map((set) => (
              <div key={set.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
                <button type="button" onClick={() => {
                  setBucket(set.metadata.sampledBucket);
                  setProgress(readAtomicRatingSparringProgress(set.metadata.sampledBucket));
                  setActiveSet(set);
                }} className="block w-full text-left font-semibold text-white hover:text-emerald-300">
                  {set.title}
                </button>
                <div className="mt-1 text-xs text-white/45">{set.moments.length} positions</div>
                <button type="button" onClick={async () => { await deleteVariantRatingSparringSet(set.id); await loadRecentSets(); }} className="mt-2 text-xs text-red-200/80 hover:text-red-100">
                  Delete
                </button>
              </div>
            ))}
          </div>
        )
      }
      recentOpen={recentOpen}
      sourceLabel="Atomic"
      startPending={status === "loading"}
      trainAs={trainAs}
    />
  );
}
