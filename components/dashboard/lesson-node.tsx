"use client";

import { BookOpen, Check, Lock, LockOpen, Star, Trophy } from "lucide-react";
import type { TrainingPathLesson, TrainingPathLessonStatus } from "@/lib/training-path-lessons";

type LessonNodeProps = {
  id: string;
  isConnectorUnlocking: boolean;
  isCurrent: boolean;
  isNodeJustUnlocked: boolean;
  isNodeUnlocking: boolean;
  onSelect: () => void;
  stars: 0 | 1 | 2 | 3;
  status: TrainingPathLessonStatus;
  title: string;
  type: TrainingPathLesson["type"];
  unitColor: string;
};

function withHexAlpha(color: string, alphaHex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  return `${color}${alphaHex}`;
}

export function LessonNode({
  id,
  isConnectorUnlocking,
  isCurrent,
  isNodeJustUnlocked,
  isNodeUnlocking,
  onSelect,
  stars,
  status,
  title,
  type,
  unitColor,
}: LessonNodeProps) {
  const isUnlocking = isConnectorUnlocking || isNodeUnlocking || isNodeJustUnlocked;
  const isLocked = status === "locked" || isUnlocking;
  const isCompleted = status === "completed";
  const isDisplayedCurrent = isCurrent && !isUnlocking;
  const size = type === "boss" ? 88 : 72;
  const Icon = type === "story" ? BookOpen : type === "boss" ? Trophy : Check;
  let unlockState = "available";
  if (status === "locked") unlockState = "locked";
  if (isConnectorUnlocking) unlockState = "connector_unlocking";
  if (isNodeUnlocking) unlockState = "node_unlocking";
  if (isNodeJustUnlocked) unlockState = "node_just_unlocked";
  if (isCompleted) unlockState = "completed";

  return (
    <button
      type="button"
      onClick={() => {
        if (!isLocked) onSelect();
      }}
      data-path-lesson-node="true"
      data-lesson-id={id}
      data-unlock-state={unlockState}
      data-current-lesson={isDisplayedCurrent ? "true" : "false"}
      className={`relative flex items-center justify-center z-10 transition-transform duration-200 ${
        isLocked ? "cursor-not-allowed" : "cursor-pointer hover:scale-110"
      }`}
      style={{ width: size, height: size }}
      disabled={isLocked}
      title={title}
    >
      {isDisplayedCurrent ? (
        <div className="absolute inset-0 rounded-full animate-ping border border-white/45 bg-white/20" />
      ) : null}

      <div
        className={`w-full h-full rounded-full flex items-center justify-center border-4 transition-all ${
          isNodeUnlocking ? "path-node-lock-shake" : ""
        } ${isNodeJustUnlocked ? "path-node-unlock-flash" : ""}`}
        style={{
          backgroundColor: isCompleted ? unitColor : isDisplayedCurrent ? unitColor : "#374151",
          borderColor:
            isCompleted || isDisplayedCurrent || isNodeUnlocking || isNodeJustUnlocked
              ? "#ffffff"
              : "#4b5563",
          boxShadow: isDisplayedCurrent ? `0 0 28px ${withHexAlpha(unitColor, "90")}` : "none",
        }}
      >
        {isCompleted ? (
          <Check size={36} className="text-white" strokeWidth={4} />
        ) : isNodeUnlocking ? (
          <span className="relative inline-flex items-center justify-center">
            <Lock size={26} className="text-white/90" />
            <span className="absolute -right-4 -top-3 text-lg path-node-key-pop" aria-hidden>
              ??
            </span>
          </span>
        ) : isNodeJustUnlocked ? (
          <LockOpen size={28} className="text-white" />
        ) : isLocked ? (
          <Lock size={28} className="text-gray-500" />
        ) : (
          <Icon size={32} className="text-white" />
        )}
      </div>

      {isCompleted && stars > 0 ? (
        <div className="absolute -bottom-6 flex gap-1">
          {[1, 2, 3].map((star) => (
            <Star
              key={`lesson-star-${id}-${star}`}
              size={16}
              className={star <= stars ? "text-yellow-400 fill-yellow-400" : "text-gray-600"}
            />
          ))}
        </div>
      ) : null}

      {isDisplayedCurrent ? (
        <div className="absolute -top-20 animate-bounce" data-current-pawn="true">
          <div className="w-16 h-16 rounded-full border border-white/70 bg-white/90 shadow-lg flex items-center justify-center text-3xl text-slate-900">
            {"\u265F\uFE0F"}
          </div>
        </div>
      ) : null}
    </button>
  );
}
