import { Suspense } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import {
  getCachedQuickPlayPositionPool,
  pickPersonalizedPositionsFromPool,
} from "@/lib/position-pack-cache";

const DAILY_SET_POSITION_COUNT = 6;

async function QuickPlayData() {
  noStore();

  const now = Date.now();
  const dayKey = new Date(now).toISOString().slice(0, 10);

  const pool = await getCachedQuickPlayPositionPool({
    targetCount: DAILY_SET_POSITION_COUNT,
    now,
  });
  const positions = pickPersonalizedPositionsFromPool({
    pool,
    targetCount: DAILY_SET_POSITION_COUNT,
    seedKey: `daily-set:${dayKey}`,
  });

  return (
    <QuickPlayClient
      positions={positions}
      sessionSource={{
        mode: "quick_play",
        setId: `daily-set:${dayKey}`,
        setTitle: "Daily Set",
      }}
    />
  );
}

function LoadingState() {
  return (
    <div className="w-full flex items-center justify-center min-h-[400px]">
      <div className="text-white/60 text-sm">Loading positions...</div>
    </div>
  );
}

export default function QuickPlayPage() {
  return (
    <div className="w-full">
      <Suspense fallback={<LoadingState />}>
        <QuickPlayData />
      </Suspense>
    </div>
  );
}
