"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { subscribeToAuthState } from "@/lib/auth/browser-client";
import { ensureLocalProgressionScope } from "@/lib/progression-cloud-sync-metadata";
import { hasEnvVars } from "@/lib/utils";

const TrainingOwner = createContext<string | null>(null);
export const useTrainingOwner = () => useContext(TrainingOwner);

export function TrainingAccount({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState<string | null | undefined>(hasEnvVars ? undefined : null);
  useEffect(() => {
    if (!hasEnvVars) return;
    const subscription = subscribeToAuthState((_, session) => {
      const userId = session?.user.id ?? null;
      if (userId) ensureLocalProgressionScope(userId);
      setOwner(userId);
    });
    return () => subscription.unsubscribe();
  }, []);
  if (owner === undefined) return null;
  return <TrainingOwner.Provider key={owner ?? "guest"} value={owner}>{children}</TrainingOwner.Provider>;
}
