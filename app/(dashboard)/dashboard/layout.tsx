import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";

export default function DashboardPageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="journeyLayout flex min-h-screen bg-[#141312]">
      <Suspense fallback={<div className="hidden w-[92px] shrink-0 lg:block" />}>
        <Sidebar />
      </Suspense>
      <main id="with-notes" className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
