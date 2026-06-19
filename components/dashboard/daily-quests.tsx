"use client";

import { Check, Circle } from "lucide-react";

interface Quest {
  id: string;
  title: string;
  target: number;
  current: number;
  xpReward: number;
  completed: boolean;
}

interface DailyQuestsProps {
  isCollapsed?: boolean;
}

// Mock data - in production this would come from API/localStorage
const DEFAULT_QUESTS: Quest[] = [
  { id: "1", title: "Solve positions", target: 10, current: 5, xpReward: 50, completed: false },
  { id: "2", title: "Review due cards", target: 5, current: 5, xpReward: 30, completed: true },
  { id: "3", title: "Complete a set", target: 1, current: 0, xpReward: 100, completed: false },
];

export function DailyQuests({ isCollapsed = false }: DailyQuestsProps) {
  const quests = DEFAULT_QUESTS;
  const animatingQuest: string | null = null;

  // Calculate XP progress
  const totalXP = quests.reduce((sum, q) => sum + (q.completed ? q.xpReward : 0), 0);
  const maxXP = quests.reduce((sum, q) => sum + q.xpReward, 0);
  const progressPercent = (totalXP / maxXP) * 100;

  if (isCollapsed) {
    return (
      <div className="mb-3 px-2">
        <div className="flex flex-col items-center gap-2 py-2">
          <div className="text-[10px] font-medium text-white/60">Quests</div>
          <div className="w-1.5 h-10 bg-white/10 rounded-full overflow-hidden">
            <div
              className="w-full bg-gradient-to-b from-violet-500 to-purple-400 rounded-full transition-all duration-500"
              style={{ height: `${progressPercent}%` }}
            />
          </div>
          <div className="text-[10px] text-white/50">{Math.round(progressPercent)}%</div>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-3 px-3">
      <div className="rounded-lg border border-white/10 bg-[#1a1a1a] p-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-medium text-white/80">Daily Quests</h3>
          <span className="text-[10px] text-violet-300/80 font-medium">
            +{totalXP} XP
          </span>
        </div>

        <div className="space-y-2">
          {quests.map((quest) => (
            <QuestRow
              key={quest.id}
              quest={quest}
              isAnimating={animatingQuest === quest.id}
            />
          ))}
        </div>

        {/* Mini progress bar */}
        <div className="mt-3 h-1 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-purple-400 rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function QuestRow({
  quest,
  isAnimating,
}: {
  quest: Quest;
  isAnimating: boolean;
}) {
  const progress = Math.min(100, (quest.current / quest.target) * 100);
  const isComplete = quest.completed || quest.current >= quest.target;

  return (
    <div className="flex items-center gap-2">
      {/* Status icon */}
      <div
        className={`
          w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0
          transition-all duration-300
          ${isComplete
            ? "bg-emerald-500/20 text-emerald-400 scale-100"
            : "bg-white/5 text-white/30"
          }
          ${isAnimating ? "scale-125" : ""}
        `}
      >
        {isComplete ? (
          <Check size={12} strokeWidth={3} />
        ) : (
          <Circle size={12} strokeWidth={2} />
        )}
      </div>

      {/* Quest info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className={`text-xs truncate ${isComplete ? "text-white/50 line-through" : "text-white/70"}`}>
            {quest.title}
          </span>
          <span className={`text-[10px] ${isComplete ? "text-emerald-400/70" : "text-white/40"}`}>
            {quest.current}/{quest.target}
          </span>
        </div>
        {/* Micro progress bar */}
        {!isComplete && (
          <div className="mt-1 h-0.5 bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full bg-white/20 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {/* XP reward */}
      <span className={`text-[10px] font-medium ${isComplete ? "text-violet-300/60" : "text-violet-300/80"}`}>
        +{quest.xpReward}
      </span>
    </div>
  );
}
