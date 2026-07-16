import { DashboardFooterLinks } from "@/components/dashboard/dashboard-footer-links";
import { DashboardPathShell } from "@/components/dashboard/dashboard-path-shell";
import { HowItWorksFloat } from "@/components/dashboard/how-it-works-float";
import { UnitPathContainer } from "@/components/dashboard/unit-path";
import { ModeBrief } from "@/components/mode-brief";

export const metadata: Metadata = {
  title: "Mastery Path",
  description:
    "Train chess decisions from real master games, then compare your line with the game continuation.",
  alternates: { canonical: "/dashboard" },
};

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-3 pb-20 pt-2 sm:px-4 lg:px-6">
      <ModeBrief
        title="Mastery Path"
        showRestoreBubble={false}
        className="px-2 sm:px-4 lg:px-6"
        expandedClassName="mb-4"
        collapsedClassName="mb-0"
      >
        Structured lessons from real games. We give you a balanced position, you play a few moves, then compare your line with the actual game.
      </ModeBrief>
      <DashboardPathShell>
        <UnitPathContainer />
      </DashboardPathShell>
      <footer className="mt-10 border-t border-white/10 pt-4 text-xs text-white/60">
        <DashboardFooterLinks />
      </footer>
      <HowItWorksFloat />
    </div>
  );
}
import type { Metadata } from "next";
