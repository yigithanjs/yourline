"use client";

import type { ReactNode } from "react";

type DashboardPathShellProps = {
  children: ReactNode;
};

export function DashboardPathShell({ children }: DashboardPathShellProps) {
  return (
    <div
      data-path-container-background-visible="false"
      className="px-2 pb-5 sm:px-4 lg:px-6"
    >
      {children}
    </div>
  );
}
