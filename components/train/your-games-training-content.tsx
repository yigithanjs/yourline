"use client";

import { TrainingAccount } from "./training-account";
import { PgnTrainingClient } from "@/components/train/pgn-training-client";

export function YourGamesTrainingContent() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <TrainingAccount><PgnTrainingClient /></TrainingAccount>
    </div>
  );
}
