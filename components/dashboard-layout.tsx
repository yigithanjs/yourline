"use client";

import { Suspense } from "react";
import { Sidebar } from "./sidebar";
import { DecorativeSvgBackground } from "./dashboard/decorative-svg-background";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <div className="flex min-h-screen bg-[#0a0a0a] overflow-x-hidden">
      {/* Left Sidebar - Sticky */}
      <Suspense fallback={<div className="w-[260px] hidden lg:block bg-[#0f0f0f]" />}>
        <Sidebar />
      </Suspense>

      {/* Main Content Area - No right panel */}
      <main className="relative isolate flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 lg:p-8">
        <DecorativeSvgBackground />
        <div className="relative z-10">{children}</div>
      </main>
    </div>
  );
}
