"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Home,
  Target,
  FileText,
  BarChart3,
  Swords,
  Zap,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Menu,
  MoreVertical,
} from "lucide-react";
import { ProfileDropdown } from "./profile-dropdown";
import { useSidebar } from "./sidebar-context";
import { useCallback, useEffect, useState } from "react";
import { useUiLocale, type UiTextKey } from "@/components/ui-locale-provider";
import {
  deleteAnalysisSnapshot,
  listRecentAnalysisSnapshots,
  renameAnalysisSnapshot,
  type AnalysisSnapshot,
} from "@/lib/analysis-board-storage";
import { formatDailySetCountdown } from "@/lib/daily-set-countdown";
import { emitNavigationLoadingStart } from "@/lib/navigation-loading-event";

type SidebarNavItem = {
  href: string;
  labelKey: UiTextKey;
  icon: typeof Home;
  color: string;
  bgColor: string;
};

type SidebarNavGroup = {
  labelKey: UiTextKey;
  items: SidebarNavItem[];
};

// Colorful nav items like Duolingo
const navGroups: SidebarNavGroup[] = [
  {
    labelKey: "nav.category_main_modes",
    items: [
      {
        href: "/dashboard",
        labelKey: "nav.training_path",
        icon: Home,
        color: "#ff4b4b",
        bgColor: "rgba(255, 75, 75, 0.15)",
      },
      {
        href: "/train/rating-sparring",
        labelKey: "nav.rating_sparring",
        icon: Swords,
        color: "#10b981",
        bgColor: "rgba(16, 185, 129, 0.15)",
      },
    ],
  },
  {
    labelKey: "nav.category_train",
    items: [
      {
        href: "/review-lab",
        labelKey: "nav.stats",
        icon: BarChart3,
        color: "#ff9600",
        bgColor: "rgba(255, 150, 0, 0.15)",
      },
      {
        href: "/train/guess-the-move",
        labelKey: "nav.guess_the_move",
        icon: BookOpen,
        color: "#a78bfa",
        bgColor: "rgba(167, 139, 250, 0.15)",
      },
    ],
  },
  {
    labelKey: "nav.category_tools",
    items: [
      {
        href: "/train/your-games",
        labelKey: "nav.your_games",
        icon: FileText,
        color: "#38bdf8",
        bgColor: "rgba(56, 189, 248, 0.15)",
      },
      {
        href: "/analysis-board",
        labelKey: "nav.analysis_board",
        icon: Target,
        color: "#2b70c9",
        bgColor: "rgba(43, 112, 201, 0.15)",
      },
    ],
  },
];

export function Sidebar() {
  const { t } = useUiLocale();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isCollapsed, toggleCollapsed, isMobileOpen, setIsMobileOpen } = useSidebar();
  const sidebarCollapsed = isCollapsed && !isMobileOpen;
  const [analysisExpanded, setAnalysisExpanded] = useState(false);
  const [recentSnapshots, setRecentSnapshots] = useState<AnalysisSnapshot[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [openSnapshotMenuId, setOpenSnapshotMenuId] = useState<string | null>(null);
  const [dailySetCountdown, setDailySetCountdown] = useState("00:00:00");

  const analysisHref = "/analysis-board";
  const isAnalysisRoute = pathname?.startsWith(analysisHref) ?? false;
  const activeSnapshotId = searchParams.get("snapshot");

  const handleNavClick = useCallback(() => {
    setIsMobileOpen(false);
  }, [setIsMobileOpen]);

  const loadRecentSnapshots = useCallback(async () => {
    setLoadingSnapshots(true);
    try {
      const items = await listRecentAnalysisSnapshots(10);
      setRecentSnapshots(items);
    } catch {
      setRecentSnapshots([]);
    } finally {
      setLoadingSnapshots(false);
    }
  }, []);

  // Load snapshots when expanded or on analysis route
  useEffect(() => {
    if (analysisExpanded) {
      loadRecentSnapshots();
    }
  }, [analysisExpanded, loadRecentSnapshots]);

  // Auto-expand when entering analysis route
  useEffect(() => {
    if (isAnalysisRoute) {
      loadRecentSnapshots();
      setAnalysisExpanded(true);
    } else {
      setAnalysisExpanded(false);
    }
  }, [isAnalysisRoute, loadRecentSnapshots]);

  useEffect(() => {
    const tick = () => setDailySetCountdown(formatDailySetCountdown(Date.now()));
    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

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
        className={`
          fixed top-0 left-0 z-[90] lg:z-50
          w-[260px] ${sidebarCollapsed ? "lg:w-[92px]" : "lg:w-[260px]"} h-[100dvh] bg-[#0f0f0f] border-r border-white/5
          flex flex-col overflow-hidden
          transition-[transform,width] duration-300
          ${isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
      >
        {/* Logo */}
        <div className="p-4 flex-shrink-0 flex items-center justify-between gap-2">
          <Link href="/dashboard" scroll={false} className="flex items-center gap-2">
            <span className={`font-bold text-white transition-all ${sidebarCollapsed ? "text-xl" : "text-2xl"}`}>
              {sidebarCollapsed ? "YL" : "yourline"}
            </span>
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/60 hover:text-white hover:bg-white/5"
            aria-label={isCollapsed ? t("nav.expand_sidebar") : t("nav.collapse_sidebar")}
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* Quick Play Button */}
        <div className="px-3 pb-5 flex-shrink-0">
          <Link
            href="/train/quick-play"
            onClick={handleNavClick}
            className="
              flex items-center justify-center gap-2 w-full
              px-4 py-3 rounded-xl
              bg-gradient-to-r from-emerald-500 to-emerald-400
              text-white font-bold text-sm uppercase tracking-wide
              transition-all duration-200
              hover:from-emerald-400 hover:to-emerald-300
              hover:shadow-lg
              active:scale-95
            "
            title={sidebarCollapsed ? t("nav.quick_play") : undefined}
          >
            <Zap size={18} fill="white" />
            {!sidebarCollapsed && <span>{t("nav.quick_play")}</span>}
          </Link>
          {!sidebarCollapsed && (
            <div className="mt-1 text-center text-[11px] text-white/55">
              {t("nav.quick_play_resets_in")} {dailySetCountdown} UTC
            </div>
          )}
        </div>

        {/* Navigation - Scrollable */}
        <nav className="flex-1 px-3 pb-2 pt-5 overflow-y-auto min-h-0">
          <div className={sidebarCollapsed ? "space-y-2" : "space-y-5"}>
            {navGroups.map((group) => (
              <div
                key={group.labelKey}
                className={
                  sidebarCollapsed
                    ? "space-y-1"
                    : "relative rounded-t-lg border-x border-t border-white/10 px-1 pb-3 pt-4"
                }
              >
                {!sidebarCollapsed && (
                  <div className="absolute -top-2.5 left-3 bg-[#0f0f0f] px-2 text-[11px] font-black uppercase tracking-[0.18em] text-white/45">
                    {t(group.labelKey)}
                  </div>
                )}

                <div className="space-y-1">
                  {group.items.map((item) => {
                    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;
                    const isAnalysisItem = item.href === analysisHref;
                    const showRecent = isAnalysisItem && analysisExpanded;

                    return (
                      <div key={item.href} className="space-y-1">
                        <div className="flex items-center gap-1">
                          <Link
                            href={item.href}
                            scroll={item.href === "/dashboard" ? false : undefined}
                            onClick={(e) => {
                              if (isAnalysisItem) {
                                e.preventDefault();
                                handleNavClick();
                                if (isAnalysisRoute && !activeSnapshotId) {
                                  emitNavigationLoadingStart();
                                  router.push(`/analysis-board?new=${Date.now()}`);
                                  return;
                                }
                                emitNavigationLoadingStart();
                                router.push("/analysis-board");
                                return;
                              }
                              handleNavClick();
                            }}
                            className={`
                              flex-1 flex items-center ${sidebarCollapsed ? "justify-center" : "gap-3"} px-3 py-3 rounded-xl border
                              transition-all duration-200
                              ${isActive
                                ? "border-white/20 shadow-[0_0_0_1px_rgba(255,255,255,0.04)_inset]"
                                : "border-transparent hover:border-white/10 hover:bg-white/5"
                              }
                            `}
                            style={{
                              backgroundColor: isActive ? item.bgColor : "transparent",
                            }}
                            title={sidebarCollapsed ? t(item.labelKey) : undefined}
                          >
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                              style={{ backgroundColor: item.color }}
                            >
                              <Icon size={20} className="text-white" />
                            </div>
                            {!sidebarCollapsed && (
                              <span
                                className="font-bold tracking-wide text-sm"
                                style={{ color: isActive ? item.color : "#fff" }}
                              >
                                {t(item.labelKey)}
                              </span>
                            )}
                          </Link>

                          {/* Expand button for Analysis */}
                          {isAnalysisItem && !sidebarCollapsed && (
                            <button
                              type="button"
                              onClick={() => setAnalysisExpanded((prev) => !prev)}
                              className="h-10 w-8 rounded-lg border border-white/10 text-white/60 hover:text-white hover:bg-white/5 flex items-center justify-center"
                              aria-label={
                                analysisExpanded
                                  ? t("nav.collapse_saved_analyses")
                                  : t("nav.expand_saved_analyses")
                              }
                            >
                              {analysisExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                          )}
                        </div>

                        {/* Recent snapshots under Analysis */}
                        {showRecent && !sidebarCollapsed && (
                          <div className="ml-3 pl-3 border-l border-white/10 space-y-1">
                            {loadingSnapshots ? (
                              <div className="text-[11px] text-white/45 py-1">{t("nav.loading")}</div>
                            ) : recentSnapshots.length === 0 ? (
                              <div className="text-[11px] text-white/45 py-1">{t("nav.no_saved_analyses")}</div>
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
                                        router.push(`/analysis-board?snapshot=${snapshot.id}`);
                                      }}
                                      className={`flex-1 text-left text-[12px] px-2 py-1.5 rounded-md truncate transition-colors
                                        ${activeSnapshotId === snapshot.id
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
                                          prev === snapshot.id ? null : snapshot.id,
                                        )
                                      }
                                      className="h-6 w-5 rounded text-white/40 hover:text-white hover:bg-white/5 flex items-center justify-center"
                                      aria-label={t("nav.analysis_snapshot_menu")}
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
                                          if (!newTitle || newTitle === snapshot.title) {
                                            setOpenSnapshotMenuId(null);
                                            return;
                                          }
                                          try {
                                            await renameAnalysisSnapshot(snapshot.id, newTitle);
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
                                            await deleteAnalysisSnapshot(snapshot.id);
                                            setOpenSnapshotMenuId(null);
                                            await loadRecentSnapshots();
                                            if (isAnalysisRoute && activeSnapshotId === snapshot.id) {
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
        <div className="p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] border-t border-white/5 flex-shrink-0 bg-[#0f0f0f]">
          <ProfileDropdown isCollapsed={sidebarCollapsed} onNavigate={handleNavClick} />
        </div>
      </aside>

      {/* Spacer for desktop to push content right */}
      <div
        className={`hidden lg:block flex-shrink-0 transition-[width] duration-300 ${sidebarCollapsed ? "w-[92px]" : "w-[260px]"}`}
      />

      {!isMobileOpen && (
        <button
          onClick={() => setIsMobileOpen(true)}
          className="fixed z-[100] lg:hidden h-11 w-11 rounded-xl border flex items-center justify-center left-4 bottom-[calc(env(safe-area-inset-bottom)+16px)] bg-[#131720]/90 border-white/15 shadow-lg backdrop-blur touch-manipulation"
          aria-label={t("nav.open_menu")}
        >
          <Menu size={20} className="text-white" />
        </button>
      )}
    </>
  );
}
