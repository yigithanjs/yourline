"use client";

import { Suspense } from "react";
import { Sidebar } from "./sidebar";
import { DailyQuestsPanel } from "./daily-quests-panel";
import { DecorativeSvgBackground } from "./dashboard/decorative-svg-background";
import { TrainingDataProvider } from "@/components/dashboard/training-data-provider";

interface DashboardLayoutWithQuestsProps {
  children: React.ReactNode;
}

export function DashboardLayoutWithQuests({ children }: DashboardLayoutWithQuestsProps) {
  return (
    <div className="flex min-h-screen bg-[#0a0a0a]">
      {/* Left Sidebar - Sticky */}
      <Suspense fallback={<div className="w-[260px] hidden lg:block bg-[#0f0f0f]" />}>
        <Sidebar />
      </Suspense>

      {/* Main Content Area */}
      <TrainingDataProvider>
        <div className="relative isolate flex flex-1 min-w-0 overflow-hidden">
          <DecorativeSvgBackground />
          {/* Center - Main Content */}
          <main className="relative z-10 flex-1 min-w-0 overflow-x-hidden p-4 lg:p-8">
            {children}

            {/* Mobile/Tablet: quests below path */}
            <div className="xl:hidden mt-8 max-w-2xl mx-auto">
              <DailyQuestsPanel />
            </div>
          </main>

          {/* Right Panel - Daily Quests (only on Learn page) */}
          <div
            data-dashboard-quests-sticky="true"
            className="relative z-10 hidden w-[400px] flex-shrink-0 self-start p-4 pl-0 lg:p-8 xl:sticky xl:top-6 xl:block"
          >
            <div className="xl:max-h-[calc(100vh-3rem)] xl:overflow-visible">
              <DailyQuestsPanel />
            </div>
          </div>
        </div>
      </TrainingDataProvider>
    </div>
  );
}
