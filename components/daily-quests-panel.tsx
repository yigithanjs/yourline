"use client";

import { useMemo, type ReactNode } from "react";
import { Check, Flame, Swords } from "lucide-react";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";
import { ModeBriefRestoreBubble, useModeBriefDisclosure } from "@/components/mode-brief";
import {
  getDailyQuestSummary,
  type DailyQuestId,
  type DailyQuestProgressItem,
} from "@/lib/daily-quests";
import Link from "next/link";

type QuestVisual = {
  icon: ReactNode;
  iconBgClass: string;
};

const QUEST_VISUALS: Record<DailyQuestId, QuestVisual> = {
  complete_any_training_session: {
    icon: <Swords size={18} className="text-[#ff9600]" />,
    iconBgClass: "bg-[#ff960020]",
  },
};

function QuestItem({ quest }: { quest: DailyQuestProgressItem }) {
  const progress = Math.min(100, (quest.current / quest.target) * 100);
  const visual = QUEST_VISUALS[quest.id];

  return (
    <div className="flex items-center gap-3 px-6 py-4 hover:bg-white/5 transition-colors">
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${visual.iconBgClass}`}
      >
        {visual.icon}
      </div>

      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium truncate ${quest.completed ? "text-white/50 line-through" : "text-white"}`}>
          {quest.title}
        </p>

        <div className="mt-1.5 h-2 bg-white/10 rounded-full overflow-hidden flex items-center">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${progress}%`,
              backgroundColor: quest.completed ? "#58cc02" : "#ff9600",
            }}
          />
        </div>

        <p className="text-xs text-white/40 mt-1">
          {quest.current} / {quest.target}
        </p>
      </div>

      {quest.completed && <Check size={18} className="text-emerald-400" />}
    </div>
  );
}

function DailyStreak({ streakDays, streakSubtitle }: { streakDays: number; streakSubtitle: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#ff7a1a66] bg-[linear-gradient(145deg,rgba(255,122,26,0.16),rgba(48,28,12,0.96)_45%,rgba(29,20,12,0.98)_100%)] px-5 py-4">
      <div className="absolute -right-5 -bottom-6 opacity-20 pointer-events-none">
        <Flame size={92} fill="#ff7a1a" strokeWidth={0} />
      </div>
      <div className="relative">
        <div className="flex items-center gap-2 text-[#ff8f2d] text-sm font-bold uppercase tracking-[0.12em]">
          <Flame size={15} fill="#ff8f2d" strokeWidth={0} />
          <span>Streak</span>
        </div>
        <div className="mt-3 flex items-end gap-2">
          <span className="text-4xl leading-none font-black text-[#ff7a1a]">{streakDays}</span>
          <span className="text-[#ff8f2d] mb-1">days</span>
        </div>
        <p className="mt-2 text-xs text-[#ffb174]/85">{streakSubtitle}</p>
      </div>
    </div>
  );
}

export function DailyQuestsPanel() {
  const masteryBrief = useModeBriefDisclosure("Mastery Path");
  const {
    sessions,
    dailyQuestHistory,
    refreshedAt,
    isAuthenticated,
    authResolved,
  } = useDashboardTrainingData();

  const summary = useMemo(() => {
    if (!authResolved || !isAuthenticated) {
      return null;
    }

    return getDailyQuestSummary({
      sessions,
      history: dailyQuestHistory,
      now: refreshedAt,
    });
  }, [authResolved, isAuthenticated, sessions, dailyQuestHistory, refreshedAt]);

  if (!authResolved) {
    return (
      <div className="w-full">
        <div className="space-y-4 max-w-full">
          <div className="h-48 rounded-2xl border border-white/10 bg-[#151515] animate-pulse" />
          <div className="h-36 rounded-2xl border border-white/10 bg-[#151515] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="w-full">
        <div className="space-y-4 max-w-full">
          <div className="rounded-2xl border border-white/10 bg-[#151515] overflow-hidden p-6">
            <h3 className="font-bold text-white uppercase tracking-wide text-sm">
              Daily Quests
            </h3>
            <p className="mt-3 text-sm text-white/70">
              Sign in to track your daily quests, streak, and synced training progress.
            </p>
            <Link
              href="/auth/login?next=%2Fdashboard"
              className="mt-4 inline-flex items-center justify-center rounded-md border border-emerald-300/30 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 hover:bg-emerald-500/30"
            >
              Sign in to continue
            </Link>
          </div>
          <DailyStreak
            streakDays={0}
            streakSubtitle="Sign in to start your streak."
          />
          <ModeBriefRestoreBubble
            title="Mastery Path"
            dismissed={masteryBrief.dismissed}
            onRestore={masteryBrief.restore}
            className="ml-auto"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="space-y-4 max-w-full">
        <div className="rounded-2xl border border-white/10 bg-[#151515] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5">
            <h3 className="font-bold text-white uppercase tracking-wide text-sm">
              Daily Quests
            </h3>
          </div>

          <div className="divide-y divide-white/5">
            {summary?.quests.map((quest) => (
              <QuestItem key={quest.id} quest={quest} />
            ))}
          </div>
        </div>

        <DailyStreak
          streakDays={summary?.streakDays ?? 0}
          streakSubtitle={summary?.streakSubtitle ?? "Keep your daily quests alive."}
        />
        <ModeBriefRestoreBubble
          title="Mastery Path"
          dismissed={masteryBrief.dismissed}
          onRestore={masteryBrief.restore}
          className="ml-auto"
        />
      </div>
    </div>
  );
}
