"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { NAVIGATION_LOADING_START_EVENT } from "@/lib/navigation-loading-event";

const SHOW_DELAY_MS = 120;
const MIN_VISIBLE_MS = 260;
const STALE_TIMEOUT_MS = 8000;

function findAnchor(target: EventTarget | null): HTMLAnchorElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLAnchorElement>("a[href]");
}

function isModifiedClick(event: MouseEvent): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

function shouldShowForAnchor(anchor: HTMLAnchorElement): boolean {
  const rawHref = anchor.getAttribute("href");
  if (!rawHref || rawHref.startsWith("#")) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;
  if (/^(mailto|tel):/i.test(rawHref)) return false;

  const nextUrl = new URL(anchor.href);
  const currentUrl = new URL(window.location.href);
  if (nextUrl.origin !== currentUrl.origin) return false;

  return nextUrl.pathname !== currentUrl.pathname || nextUrl.search !== currentUrl.search;
}

export function NavigationLoadingIndicator() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [isActive, setIsActive] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const startedAtRef = useRef(0);
  const visibleRef = useRef(false);
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const staleTimerRef = useRef<number | null>(null);

  const clearTimer = useCallback((timerRef: MutableRefObject<number | null>) => {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const finishLoading = useCallback(() => {
    if (startedAtRef.current === 0) return;

    clearTimer(showTimerRef);
    clearTimer(staleTimerRef);
    clearTimer(hideTimerRef);

    const elapsedMs = Date.now() - startedAtRef.current;
    const hideDelayMs = visibleRef.current ? Math.max(0, MIN_VISIBLE_MS - elapsedMs) : 0;

    hideTimerRef.current = window.setTimeout(() => {
      startedAtRef.current = 0;
      visibleRef.current = false;
      setIsVisible(false);
      setIsActive(false);
      hideTimerRef.current = null;
    }, hideDelayMs);
  }, [clearTimer]);

  const startLoading = useCallback(() => {
    clearTimer(showTimerRef);
    clearTimer(hideTimerRef);
    clearTimer(staleTimerRef);

    startedAtRef.current = Date.now();
    visibleRef.current = false;
    setIsActive(true);
    setIsVisible(false);

    showTimerRef.current = window.setTimeout(() => {
      visibleRef.current = true;
      setIsVisible(true);
      showTimerRef.current = null;
    }, SHOW_DELAY_MS);

    staleTimerRef.current = window.setTimeout(finishLoading, STALE_TIMEOUT_MS);
  }, [clearTimer, finishLoading]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || isModifiedClick(event)) return;
      const anchor = findAnchor(event.target);
      if (!anchor || !shouldShowForAnchor(anchor)) return;
      startLoading();
    };

    const handleProgrammaticNavigation = () => startLoading();

    document.addEventListener("click", handleClick, true);
    window.addEventListener(NAVIGATION_LOADING_START_EVENT, handleProgrammaticNavigation);
    window.addEventListener("popstate", handleProgrammaticNavigation);

    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener(NAVIGATION_LOADING_START_EVENT, handleProgrammaticNavigation);
      window.removeEventListener("popstate", handleProgrammaticNavigation);
    };
  }, [startLoading]);

  useEffect(() => {
    finishLoading();
  }, [finishLoading, routeKey]);

  useEffect(() => {
    return () => {
      clearTimer(showTimerRef);
      clearTimer(hideTimerRef);
      clearTimer(staleTimerRef);
    };
  }, [clearTimer]);

  if (!isActive) return null;

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-0 z-[1000] transition-opacity duration-200 ${
        isVisible ? "opacity-100" : "opacity-0"
      }`}
      role="status"
      aria-live="polite"
      aria-label="Loading next page"
    >
      <div className="h-1 overflow-hidden bg-white/10 shadow-[0_8px_28px_rgba(16,185,129,0.22)]">
        <div className="navigation-loading-bar h-full w-1/3 rounded-r-full bg-gradient-to-r from-emerald-300 via-sky-300 to-yellow-200" />
      </div>
      <div className="absolute left-1/2 top-3 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-[#101a16]/90 px-3 py-1.5 text-xs font-black uppercase tracking-[0.14em] text-emerald-100 shadow-2xl shadow-emerald-950/30 backdrop-blur sm:flex">
        <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.85)]" />
        Loading next page
      </div>
    </div>
  );
}
