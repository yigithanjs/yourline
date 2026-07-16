"use client";

import { useEffect } from "react";
import { syncActivationMilestones } from "@/lib/activation-milestones";

export function ActivationSync() {
  useEffect(() => {
    void syncActivationMilestones().catch((error: unknown) => {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[activation] milestone sync failed",
          error instanceof Error ? error.message : error,
        );
      }
    });
  }, []);

  return null;
}
