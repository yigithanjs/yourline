"use client";

import { useState, useEffect } from "react";
import { CircularProgress } from "@/components/ui/circular-progress";

interface XPBadgeProps {
  level: number;
  currentXP: number;
  xpToNextLevel: number;
  isCollapsed?: boolean;
}

// Get badge icon based on level tier
function getBadgeTier(level: number): {
  icon: string;
  name: string;
  color: string;
  glowColor: string;
} {
  if (level >= 50) return { icon: "👑", name: "Grandmaster", color: "#fbbf24", glowColor: "rgba(251,191,36,0.4)" };
  if (level >= 40) return { icon: "💎", name: "Diamond", color: "#22d3ee", glowColor: "rgba(34,211,238,0.4)" };
  if (level >= 30) return { icon: "🥇", name: "Gold", color: "#fbbf24", glowColor: "rgba(251,191,36,0.4)" };
  if (level >= 20) return { icon: "🥈", name: "Silver", color: "#9ca3af", glowColor: "rgba(156,163,175,0.4)" };
  if (level >= 10) return { icon: "🥉", name: "Bronze", color: "#b45309", glowColor: "rgba(180,83,9,0.4)" };
  return { icon: "🌱", name: "Novice", color: "#22c55e", glowColor: "rgba(34,197,94,0.4)" };
}

export function XPBadge({
  level,
  currentXP,
  xpToNextLevel,
  isCollapsed = false,
}: XPBadgeProps) {
  const [showLevelUp, setShowLevelUp] = useState(false);
  const progress = Math.min(100, (currentXP / xpToNextLevel) * 100);
  const tier = getBadgeTier(level);

  // Level up animation trigger (demo - would be triggered by prop change)
  useEffect(() => {
    // This would check if level changed from props
    const timer = setTimeout(() => {
      if (progress >= 100) {
        setShowLevelUp(true);
        setTimeout(() => setShowLevelUp(false), 3000);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [progress]);

  if (isCollapsed) {
    return (
      <div className="mb-3 px-2">
        <div className="flex flex-col items-center gap-1">
          <CircularProgress
            value={progress}
            size={44}
            strokeWidth={3}
            gradientFrom={tier.color}
            gradientTo={tier.color}
          >
            <span className="text-lg">{tier.icon}</span>
          </CircularProgress>
          <span className="text-[10px] font-bold text-white/70">{level}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-3 px-3">
      <div
        className={`
          rounded-lg border border-white/10 bg-[#1a1a1a] p-3
          transition-all duration-300
          ${showLevelUp ? "ring-2 ring-yellow-400/50 shadow-[0_0_20px_rgba(251,191,36,0.3)]" : ""}
        `}
      >
        <div className="flex items-center gap-3">
          {/* Circular badge */}
          <CircularProgress
            value={progress}
            size={48}
            strokeWidth={4}
            gradientFrom={tier.color}
            gradientTo={tier.color}
          >
            <span className="text-xl">{tier.icon}</span>
          </CircularProgress>

          {/* Level info */}
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">Level {level}</span>
              <span
                className="text-[10px] px-1.5 py-0.5 rounded-full border"
                style={{
                  borderColor: tier.color,
                  color: tier.color,
                  backgroundColor: `${tier.color}15`,
                }}
              >
                {tier.name}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${progress}%`,
                  backgroundColor: tier.color,
                }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-white/50">
              <span>{currentXP} XP</span>
              <span>{xpToNextLevel} XP</span>
            </div>
          </div>
        </div>

        {/* Level up celebration */}
        {showLevelUp && (
          <div className="mt-2 text-center py-1 px-2 rounded bg-yellow-500/10 border border-yellow-500/20">
            <span className="text-xs text-yellow-400 font-medium">🎉 Level Up! Keep it up!</span>
          </div>
        )}
      </div>
    </div>
  );
}

// Mini version for inline display
export function XPBadgeMini({ level }: { level: number }) {
  const tier = getBadgeTier(level);
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border"
      style={{
        borderColor: tier.color,
        color: tier.color,
        backgroundColor: `${tier.color}15`,
      }}
    >
      <span>{tier.icon}</span>
      <span>Lvl {level}</span>
    </span>
  );
}
