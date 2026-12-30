"use client";
import { useTrainingOwner } from "./training-account";
import { sparringLogin, useSparringReturn } from "@/lib/sparring-return";
import { useRouter } from "next/navigation";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useModeBriefDisclosure } from "@/components/mode-brief";
import { CrazyhouseRatingSparringSession } from "@/components/train/crazyhouse-rating-sparring-session";
import { RatingSparringSetupView } from "@/components/train/rating-sparring-setup-view";
import type { CrazyhouseRatingSparringGameMetadata } from "@/lib/crazyhouse-rating-sparring";
import { requestCrazyhouseRatingSparring } from "@/lib/api/lichess-client";
import { readBrowserSessionUser } from "@/lib/auth/browser-client";
import {
  RATING_SPARRING_BUCKETS,
  resolveRatingSparringGoal,
} from "@/lib/rating-sparring-progress";
import {
  createEmptyVariantRatingSparringProgress,
  readVariantRatingSparringProgress,
  type VariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";
import { syncVariantRatingSparringProgressWithCloud } from "@/lib/variants/variant-rating-sparring-cloud-progress";
import { useFairyStockfishPreload } from "@/lib/variants/use-fairy-stockfish-preload";
import {
  buildCrazyhouseRatingSparringSet,
  type CrazyhouseRatingSparringSet,
} from "@/lib/variants/crazyhouse-rating-sparring-set";
import {
  deleteVariantRatingSparringSet,
  listRecentVariantRatingSparringSets,
  saveVariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-storage";

const CRAZYHOUSE_SELECTED_BUCKET_KEY = "yourline.ratingSparring.crazyhouseSelectedBucket.v1";
const MAX_GAME_PREPARATION_ATTEMPTS = 4;

type CrazyhouseSetupStatus = "idle" | "finding" | "ready" | "loading" | "error";

function isCrazyhouseMetadata(value: unknown): value is CrazyhouseRatingSparringGameMetadata {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    row.variant === "crazyhouse" &&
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
    const bucket = Number(window.localStorage.getItem(CRAZYHOUSE_SELECTED_BUCKET_KEY));
    return RATING_SPARRING_BUCKETS.includes(bucket) ? bucket : 1500;
  } catch {
    return 1500;
  }
}

export function CrazyhouseRatingSparringClient() {
  const owner = useTrainingOwner();
  const search = useRef<AbortController | null>(null);
  const bucketRef = useRef(1500);
  const ratingBrief = useModeBriefDisclosure("Rating Sparring Crazyhouse");
  const [bucket, setBucket] = useState(1500);
  const [trainAs, setTrainAs] = useState<"white" | "black">("white");
  const [pgn, setPgn] = useState("");
  const [game, setGame] = useState<CrazyhouseRatingSparringGameMetadata | null>(null);
  const [preparedSet, setPreparedSet] = useState<CrazyhouseRatingSparringSet | null>(null);
  const [activeSet, setActiveSet] = useState<CrazyhouseRatingSparringSet | null>(null);
  const [recentSets, setRecentSets] = useState<CrazyhouseRatingSparringSet[]>([]);
  const [status, setStatus] = useState<CrazyhouseSetupStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [recentOpen, setRecentOpen] = useState(false);
  const [bucketHydrated, setBucketHydrated] = useState(false);
  const [progress, setProgress] = useState<VariantRatingSparringProgress>(() =>
    createEmptyVariantRatingSparringProgress("crazyhouse", 1500),
  );
  const busy = status === "finding" || status === "loading";
  const currentGoal = resolveRatingSparringGoal(progress.outplayed);
  const selectedProgress = useMemo(
    () => Math.min(100, Math.round((progress.outplayed / currentGoal) * 100)),
    [currentGoal, progress.outplayed],
  );
  useFairyStockfishPreload("crazyhouse", Boolean(preparedSet || activeSet));

  useEffect(() => {
    let active = true;
    const storedBucket = readStoredBucket();
    bucketRef.current = storedBucket;
    setBucket(storedBucket);
    setProgress(readVariantRatingSparringProgress("crazyhouse", storedBucket, owner));
    setBucketHydrated(true);
    void syncVariantRatingSparringProgressWithCloud("crazyhouse", owner).then(() => {
      if (!active) return;
      setProgress(readVariantRatingSparringProgress("crazyhouse", bucketRef.current, owner));
    });
    return () => {
      active = false;
      search.current?.abort();
    };
  }, [owner]);

  const loadRecentSets = useCallback(async () => {
    try {
      setRecentSets(await listRecentVariantRatingSparringSets<CrazyhouseRatingSparringSet>("crazyhouse", 12, owner));
    } catch {
      setRecentSets([]);
    }
  }, [owner]);

  const router = useRouter();
  useSparringReturn<CrazyhouseRatingSparringSet>(
    "crazyhouse",
    owner,
    set => saveVariantRatingSparringSet("crazyhouse", set, owner),
    () => setStatus("loading"),
    set => {
      if (set) {
        setActiveSet(set);
        setBucket(set.metadata.sampledBucket);
        setTrainAs(set.metadata.trainSide);
        void loadRecentSets();
      }
      setStatus(set ? "ready" : "idle");
    },
    message => {
      setStatus("error");
      setMessage(message);
    },
  );

  useEffect(() => {
    void loadRecentSets();
  }, [loadRecentSets]);

  useEffect(() => {
    if (!bucketHydrated) return;
    bucketRef.current = bucket;
    setProgress(readVariantRatingSparringProgress("crazyhouse", bucket, owner));
    try {
      window.localStorage.setItem(CRAZYHOUSE_SELECTED_BUCKET_KEY, String(bucket));
    } catch {
      // Best-effort preference.
    }
  }, [bucket, bucketHydrated, owner]);

  const clearGame = useCallback(() => {
    search.current?.abort();
    setPgn("");
    setGame(null);
    setPreparedSet(null);
    setMessage(null);
    setStatus("idle");
  }, []);

  const prepareGame = useCallback((
    metadata: CrazyhouseRatingSparringGameMetadata,
    sourcePgn: string,
    side: "white" | "black",
  ) => buildCrazyhouseRatingSparringSet({
    metadata: { ...metadata, trainSide: side },
    pgn: sourcePgn,
  }), []);

  const fetchGame = useCallback(async () => {
    search.current?.abort();
    const controller = new AbortController();
    search.current = controller;
    const { signal } = controller;
    setStatus("finding");
    setMessage(null);
    setPgn("");
    setGame(null);
    setPreparedSet(null);
    try {
      for (let attempt = 0; attempt < MAX_GAME_PREPARATION_ATTEMPTS; attempt += 1) {
        const params = new URLSearchParams({ bucket: String(bucket), trainAs });
        const { payload, response } = await requestCrazyhouseRatingSparring(params, signal);
        if (signal.aborted) return;
        if (!response.ok || !payload) continue;
        if (typeof payload.pgn !== "string" || !payload.pgn.trim()) continue;
        if (!isCrazyhouseMetadata(payload.metadata)) continue;
        if (payload.metadata.trainSide !== trainAs) continue;
        try {
          const set = await prepareGame(payload.metadata, payload.pgn, trainAs);
          if (signal.aborted) return;
          setPgn(payload.pgn);
          setGame(payload.metadata);
          setPreparedSet(set);
          setStatus("ready");
          return;
        } catch {
          if (signal.aborted) return;
          // Try another recent game when this one cannot produce four legal moments.
        }
      }
      throw new Error("Could not find a Crazyhouse game with 4 playable positions. Try again.");
    } catch (error) {
      if (signal.aborted) return;
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not load a Crazyhouse game.");
    }
  }, [bucket, prepareGame, trainAs]);

  const changeTrainAs = (side: "white" | "black") => {
    if (side === trainAs) return;
    clearGame();
    setTrainAs(side);
  };

  const startSession = useCallback(async () => {
    if (!game || !pgn || !preparedSet) {
      setMessage("Get a Crazyhouse game first.");
      return;
    }
    setStatus("loading");
    setMessage(null);
    try {
      const user = await readBrowserSessionUser();
      if (!user) {
        router.push(sparringLogin("crazyhouse", preparedSet));
        return;
      }
      if (user.id !== owner) return;
      await saveVariantRatingSparringSet("crazyhouse", preparedSet, owner);
      setActiveSet(preparedSet);
      setStatus("ready");
      void loadRecentSets();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not save the Crazyhouse set.");
    }
  }, [game, loadRecentSets, owner, pgn, preparedSet, router]);

  if (activeSet) {
    return (
      <CrazyhouseRatingSparringSession
        set={activeSet}
        initialProgress={progress}
        onExit={() => {
          setProgress(readVariantRatingSparringProgress("crazyhouse", bucket, owner));
          setActiveSet(null);
          clearGame();
        }}
      />
    );
  }

  const progressTooltip = `Crazyhouse ${bucket}: ${progress.outplayed} resilience points of ${currentGoal}.`;

  return (
    <RatingSparringSetupView
      activeVariant="crazyhouse"
      briefDismissed={ratingBrief.dismissed}
      briefText="Pick a rating band, play your own lines from real Crazyhouse games, and compare them with the original player."
      briefTitle="Crazyhouse Rating Sparring"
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
      onCancel={clearGame}
      onGetGame={() => void fetchGame()}
      onRestoreBrief={ratingBrief.restore}
      onStart={() => void startSession()}
      onToggleRecent={() => setRecentOpen((current) => !current)}
      onTrainAsChange={(side) => void changeTrainAs(side)}
      progressCurrent={progress.outplayed}
      progressGoal={currentGoal}
      progressPercent={selectedProgress}
      progressTooltip={progressTooltip}
      recentContent={
        recentSets.length === 0 ? (
          <p className="text-sm text-white/55">No saved Crazyhouse sets yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {recentSets.map((set) => (
              <div key={set.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
                <button type="button" onClick={() => {
                  setBucket(set.metadata.sampledBucket);
                  setProgress(readVariantRatingSparringProgress("crazyhouse", set.metadata.sampledBucket, owner));
                  setActiveSet(set);
                }} className="block w-full text-left font-semibold text-white hover:text-club-300">
                  {set.title}
                </button>
                <div className="mt-1 text-xs text-white/45">{set.moments.length} positions</div>
                <button type="button" onClick={async () => { await deleteVariantRatingSparringSet(set.id, owner); await loadRecentSets(); }} className="mt-2 text-xs text-red-200/80 hover:text-red-100">
                  Delete
                </button>
              </div>
            ))}
          </div>
        )
      }
      recentOpen={recentOpen}
      sourceLabel="Crazyhouse"
      startPending={status === "loading"}
      trainAs={trainAs}
    />
  );
}
