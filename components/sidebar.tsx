"use client";

import { subscribeToAuthState } from "@/lib/auth/browser-client";
import { hasEnvVars } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Route,
  Swords,
  BookOpen,
  ScanSearch,
  Files,
  Grid2X2,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Menu,
  Archive,
  MoreVertical,
} from "lucide-react";
import { ProfileDropdown } from "./profile-dropdown";
import { useSidebar } from "./sidebar-context";
import { useCallback, useEffect, useRef, useState } from "react";
import { useUiLocale, type UiTextKey } from "@/components/ui-locale-provider";
import {
  deleteAnalysisSnapshot,
  listRecentAnalysisSnapshots,
  renameAnalysisSnapshot,
  type AnalysisSnapshot,
} from "@/lib/analysis-board-storage";
import "./club-sidebar.css";
import { emitNavigationLoadingStart } from "@/lib/navigation-loading-event";

const navGroups: {
  labelKey?: UiTextKey;
  items: { href: string; labelKey: UiTextKey; icon: typeof Route }[];
}[] = [
  {
    items: [{ href: "/dashboard", labelKey: "nav.training_path", icon: Route }],
  },
  {
    labelKey: "nav.category_train",
    items: [
      {
        href: "/train/rating-sparring",
        labelKey: "nav.rating_sparring",
        icon: Swords,
      },
      {
        href: "/train/guess-the-move",
        labelKey: "nav.guess_the_move",
        icon: BookOpen,
      },
      { href: "/review-lab", labelKey: "nav.stats", icon: ScanSearch },
    ],
  },
  {
    labelKey: "nav.category_tools",
    items: [
      { href: "/classic", labelKey: "nav.classic", icon: Archive },
      { href: "/train/your-games", labelKey: "nav.your_games", icon: Files },
      {
        href: "/analysis-board",
        labelKey: "nav.analysis_board",
        icon: Grid2X2,
      },
    ],
  },
];

export function Sidebar() {
  const { t } = useUiLocale();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isCollapsed, toggleCollapsed, isMobileOpen, setIsMobileOpen } =
    useSidebar();
  const drawer = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isMobileOpen) return;
    const opener = trigger.current;
    const panel = drawer.current;
    if (!panel) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const close = () => setIsMobileOpen(false);
    if (desktop.matches) {
      close();
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const items = Array.from(panel!.querySelectorAll<HTMLElement>("a[href], button:enabled"))
        .filter(node => node.tabIndex >= 0 && node.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    desktop.addEventListener("change", close);
    document.addEventListener("keydown", keydown);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = previous;
      if (!desktop.matches) opener?.focus({ preventScroll: true });
    };
  }, [isMobileOpen, setIsMobileOpen]);
  const sidebarCollapsed = isCollapsed && !isMobileOpen;
  const [analysisExpanded, setAnalysisExpanded] = useState(false);
  const [recentSnapshots, setRecentSnapshots] = useState<AnalysisSnapshot[]>(
    [],
  );
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [openSnapshotMenuId, setOpenSnapshotMenuId] = useState<string | null>(
    null,
  );
  const analysisHref = "/analysis-board";
  const isAnalysisRoute = pathname?.startsWith(analysisHref) ?? false;
  const activeSnapshotId = searchParams.get("snapshot");

  const handleNavClick = useCallback(() => {
    setIsMobileOpen(false);
  }, [setIsMobileOpen]);

  const snapshotRequest = useRef(0);
  const loadRecentSnapshots = useCallback(async () => {
    const request = ++snapshotRequest.current;
    setLoadingSnapshots(true);
    try {
      const items = await listRecentAnalysisSnapshots(10);
      if (request === snapshotRequest.current) setRecentSnapshots(items);
    } catch {
      if (request === snapshotRequest.current) setRecentSnapshots([]);
    } finally {
      if (request === snapshotRequest.current) setLoadingSnapshots(false);
    }
  }, []);

  useEffect(() => {
    if (!analysisExpanded) return;
    let timer: number | undefined;
    const refresh = () => void loadRecentSnapshots();
    const invalidate = () => { snapshotRequest.current += 1; };
    refresh();
    window.addEventListener("analysis-snapshots-updated", refresh);
    const subscription = hasEnvVars ? subscribeToAuthState((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
      invalidate();
      setRecentSnapshots([]);
      setOpenSnapshotMenuId(null);
      // Read the new session once the auth callback has released its lock.
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 0);
    }) : null;
    return () => {
      invalidate();
      window.clearTimeout(timer);
      subscription?.unsubscribe();
      window.removeEventListener("analysis-snapshots-updated", refresh);
    };
  }, [analysisExpanded, loadRecentSnapshots]);

  // Auto-expand when entering analysis route
  useEffect(() => {
    if (isAnalysisRoute) {
      setAnalysisExpanded(true);
    } else {
      setAnalysisExpanded(false);
    }
  }, [isAnalysisRoute]);

  return (
    <>
      {/* Mobile overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-[80] lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar - Fixed position that scrolls with viewport */}
      <aside
        ref={drawer}
        data-open={isMobileOpen}
        role={isMobileOpen ? "dialog" : undefined}
        aria-modal={isMobileOpen || undefined}
        aria-label="Navigation"
        data-compact={sidebarCollapsed}
        className={`
          clubSidebar fixed top-0 left-0 z-[90] lg:z-50
          w-[250px] ${sidebarCollapsed ? "lg:w-[92px]" : "lg:w-[250px]"} h-[100dvh] bg-[#1b1917] border-r border-white/5
          flex flex-col overflow-visible
          ${isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
      >
        <div className="clubBrand">
          <Link
            href="/dashboard"
            aria-label="Yourline"
            onClick={handleNavClick}
            scroll={false}
          >
            <Image src="/icon.png" alt="" width={34} height={34} unoptimized />
            <span className="clubLabel">
              yourline<i>.</i>
            </span>
          </Link>
          <button
            className="hidden lg:block"
            aria-expanded={!isCollapsed}
            onClick={toggleCollapsed}
            aria-label={
              isCollapsed ? t("nav.expand_sidebar") : t("nav.collapse_sidebar")
            }
          >
            {isCollapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>
          <button
            ref={closeButton}
            className="lg:hidden"
            onClick={handleNavClick}
            aria-label={t("nav.collapse_sidebar")}
          >
            <X size={19} />
          </button>
        </div>
        <nav className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-2">
          <div>
            {navGroups.map((group) => (
              <div key={group.items[0].href}>
                {group.labelKey && (
                  <small>
                    <span className="clubLabel">{t(group.labelKey)}</span>
                  </small>
                )}
                <div>
                  {group.items.map((item) => {
                    const isActive =
                      pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;
                    const isAnalysisItem = item.href === analysisHref;
                    const showRecent = isAnalysisItem && analysisExpanded;

                    return (
                      <div key={item.href} className="space-y-1">
                        <div className="flex items-center gap-1">
                          <Link
                            href={item.href}
                            onPointerEnter={() => { if (!isActive) router.prefetch(item.href); }}
                            onFocus={() => { if (!isActive) router.prefetch(item.href); }}
                            scroll={
                              item.href === "/dashboard" ? false : undefined
                            }
                            onClick={(e) => {
                              if (isAnalysisItem) {
                                e.preventDefault();
                                if (!window.crossOriginIsolated && !isAnalysisRoute) {
                                  window.location.assign(analysisHref);
                                  return;
                                }
                                handleNavClick();
                                if (isAnalysisRoute && !activeSnapshotId) {
                                  emitNavigationLoadingStart();
                                  router.push(
                                    `/analysis-board?new=${Date.now()}`,
                                  );
                                  return;
                                }
                                emitNavigationLoadingStart();
                                router.push("/analysis-board");
                                return;
                              }
                              handleNavClick();
                            }}
                            className="clubLink"
                            aria-current={isActive ? "page" : undefined}
                            aria-label={t(item.labelKey)}
                            title={
                              sidebarCollapsed ? t(item.labelKey) : undefined
                            }
                          >
                            <Icon size={19} strokeWidth={1.6} />
                            <span className="clubLabel">
                              {t(item.labelKey)}
                            </span>
                            {isActive && !isAnalysisItem && (
                              <ChevronRight
                                size={14}
                                className="clubLabel ml-auto"
                              />
                            )}
                          </Link>

                          {/* Expand button for Analysis */}
                          {isAnalysisItem && (
                            <button
                              type="button"
                              onClick={() =>
                                setAnalysisExpanded((prev) => !prev)
                              }
                              className="clubAnalysis clubLabel h-10 w-6 rounded-lg text-white/60 hover:text-white hover:bg-white/5 flex items-center justify-center"
                              aria-label={
                                analysisExpanded
                                  ? t("nav.collapse_saved_analyses")
                                  : t("nav.expand_saved_analyses")
                              }
                            >
                              {analysisExpanded ? (
                                <ChevronUp size={14} />
                              ) : (
                                <ChevronDown size={14} />
                              )}
                            </button>
                          )}
                        </div>

                        {/* Recent snapshots under Analysis */}
                        {showRecent && !sidebarCollapsed && (
                          <div className="ml-3 pl-3 border-l border-white/10 space-y-1">
                            {loadingSnapshots ? (
                              <div className="text-[11px] text-white/45 py-1">
                                {t("nav.loading")}
                              </div>
                            ) : recentSnapshots.length === 0 ? (
                              <div className="text-[11px] text-white/45 py-1">
                                {t("nav.no_saved_analyses")}
                              </div>
                            ) : (
                              recentSnapshots.map((snapshot) => (
                                <div
                                  key={snapshot.id}
                                  className="relative group"
                                >
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleNavClick();
                                        emitNavigationLoadingStart();
                                        const url = `/analysis-board?snapshot=${snapshot.id}`;
                                        if (!window.crossOriginIsolated) window.location.assign(url);
                                        else router.push(url);
                                      }}
                                      className={`flex-1 text-left text-[12px] px-2 py-1.5 rounded-md truncate transition-colors
                                        ${
                                          activeSnapshotId === snapshot.id
                                            ? "text-white bg-white/10"
                                            : "text-white/70 hover:text-white hover:bg-white/5"
                                        }`}
                                      title={snapshot.title}
                                    >
                                      {snapshot.title}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenSnapshotMenuId((prev) =>
                                          prev === snapshot.id
                                            ? null
                                            : snapshot.id,
                                        )
                                      }
                                      className="h-6 w-5 rounded text-white/40 hover:text-white hover:bg-white/5 flex items-center justify-center"
                                      aria-label={t(
                                        "nav.analysis_snapshot_menu",
                                      )}
                                    >
                                      <MoreVertical size={12} />
                                    </button>
                                  </div>

                                  {/* Dropdown menu */}
                                  {openSnapshotMenuId === snapshot.id && (
                                    <div className="absolute right-0 top-full mt-1 w-32 rounded-lg border border-white/10 bg-[#1a1a1a] shadow-lg z-20 py-1">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const newTitle = window.prompt(
                                            t("nav.rename_analysis_prompt"),
                                            snapshot.title,
                                          );
                                          if (
                                            !newTitle ||
                                            newTitle === snapshot.title
                                          ) {
                                            setOpenSnapshotMenuId(null);
                                            return;
                                          }
                                          try {
                                            await renameAnalysisSnapshot(
                                              snapshot.id,
                                              newTitle,
                                            );
                                            setOpenSnapshotMenuId(null);
                                            await loadRecentSnapshots();
                                          } catch {
                                            // Best effort
                                          }
                                        }}
                                        className="w-full text-left text-[12px] px-3 py-1.5 text-white/70 hover:text-white hover:bg-white/5"
                                      >
                                        {t("nav.rename")}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            const confirmed = window.confirm(
                                              t("nav.delete_analysis_confirm"),
                                            );
                                            if (!confirmed) return;
                                            await deleteAnalysisSnapshot(
                                              snapshot.id,
                                            );
                                            setOpenSnapshotMenuId(null);
                                            await loadRecentSnapshots();
                                            if (
                                              isAnalysisRoute &&
                                              activeSnapshotId === snapshot.id
                                            ) {
                                              emitNavigationLoadingStart();
                                              router.push("/analysis-board");
                                            }
                                          } catch {
                                            // Best effort
                                          }
                                        }}
                                        className="w-full text-left text-[12px] px-3 py-1.5 text-red-300 hover:text-red-200 hover:bg-red-500/10"
                                      >
                                        {t("nav.delete")}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </nav>

        {/* Profile - Fixed at bottom */}
        <div className="clubProfile relative z-[120] flex-shrink-0 border-t border-white/5 bg-[#1b1917] p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <ProfileDropdown
            isCollapsed={sidebarCollapsed}
            textVisible={!sidebarCollapsed}
            onNavigate={handleNavClick}
          />
        </div>
      </aside>

      {/* Spacer for desktop to push content right */}
      <div
        className={`clubSpacer hidden lg:block flex-shrink-0 ${sidebarCollapsed ? "w-[92px]" : "w-[250px]"}`}
      />

      <button
          ref={trigger}
          hidden={isMobileOpen}
          aria-haspopup="dialog"
          onClick={() => setIsMobileOpen(true)}
          className="fixed z-[100] lg:hidden h-11 w-11 rounded-xl border flex items-center justify-center left-4 bottom-[calc(env(safe-area-inset-bottom)+16px)] bg-[#221e1a]/95 border-[#eadabe]/20 shadow-lg backdrop-blur touch-manipulation"
          aria-label={t("nav.open_menu")}
        >
          <Menu size={20} className="text-[#f3e6ce]" />
      </button>
    </>
  );
}
