"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";

interface SidebarContextType {
  isCollapsed: boolean;
  setIsCollapsed: (value: boolean) => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (value: boolean) => void;
  toggleCollapsed: () => void;
  isReady: boolean;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);
const SIDEBAR_LAYOUT_CHANGE_EVENT = "yourline.sidebar.layout-change";

function dispatchSidebarLayoutChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SIDEBAR_LAYOUT_CHANGE_EVENT));
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  // Start with default (expanded) to match server render
  const [isCollapsed, setIsCollapsedState] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isReady, setIsReady] = useState(false);

  // After mount, read from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("sidebar-collapsed");
      if (saved === "true") {
        setIsCollapsedState(true);
        dispatchSidebarLayoutChange();
      }
    } catch {
      // Ignore localStorage errors
    }
    setIsReady(true);
  }, []);

  const setIsCollapsed = useCallback((value: boolean) => {
    setIsCollapsedState(value);
    dispatchSidebarLayoutChange();
    try {
      localStorage.setItem("sidebar-collapsed", String(value));
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setIsCollapsedState((prev) => {
      const newValue = !prev;
      try {
        localStorage.setItem("sidebar-collapsed", String(newValue));
      } catch {
        // Ignore localStorage errors
      }
      dispatchSidebarLayoutChange();
      return newValue;
    });
  }, []);

  return (
    <SidebarContext.Provider
      value={{
        isCollapsed,
        setIsCollapsed,
        isMobileOpen,
        setIsMobileOpen,
        toggleCollapsed,
        isReady,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (context === undefined) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
}
