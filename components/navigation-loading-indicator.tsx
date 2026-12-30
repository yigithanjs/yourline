"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { NAVIGATION_LOADING_START_EVENT } from "@/lib/navigation-loading-event";

const SHOW_DELAY_MS = 210;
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
  const [isVisible, setIsVisible] = useState(false);
  const showTimerRef = useRef<number | null>(null);
  const staleTimerRef = useRef<number | null>(null);

  const clearTimer = useCallback((timerRef: MutableRefObject<number | null>) => {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const finishLoading = useCallback(() => {
    clearTimer(showTimerRef);
    clearTimer(staleTimerRef);
    setIsVisible(false);
  }, [clearTimer]);

  const startLoading = useCallback(() => {
    clearTimer(showTimerRef);
    clearTimer(staleTimerRef);
    showTimerRef.current = window.setTimeout(() => {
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
      clearTimer(staleTimerRef);
    };
  }, [clearTimer]);

  if (!isVisible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[1000] h-[2px] overflow-hidden"
      role="status"
      aria-label="Loading next page"
    >
      <div className="navigation-loading-bar h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-[#d59763] to-[#b75134]" />
    </div>
  );
}
