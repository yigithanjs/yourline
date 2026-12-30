"use client";

import { Suspense } from "react";
import { Sidebar } from "./sidebar";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <div className="club flex min-h-screen bg-[#171513] overflow-x-hidden">
      {/* Left Sidebar - Sticky */}
      <Suspense fallback={<div className="w-[250px] hidden lg:block bg-[#0f0f0f]" />}>
        <Sidebar />
      </Suspense>

      {/* Main Content Area - No right panel */}
      <main className="clubMain relative isolate flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 lg:p-8">
        <div className="relative z-10">{children}</div>
      </main>
    </div>
  );
}
