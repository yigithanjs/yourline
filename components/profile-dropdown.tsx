"use client";
import { checkCourseStaff } from "@/lib/api/course-client";

import { useState, useRef, useEffect } from "react";
import { Settings, LogOut } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { readBrowserSessionUser, signOut } from "@/lib/auth/browser-client";
import { clearLocalAccountData } from "@/lib/local-account-storage";
import { useUiLocale } from "@/components/ui-locale-provider";

interface ProfileDropdownProps {
  isCollapsed?: boolean;
  textVisible?: boolean;
  onNavigate?: () => void;
}

export function ProfileDropdown({
  isCollapsed = false,
  textVisible = !isCollapsed,
  onNavigate,
}: ProfileDropdownProps) {
  const { t } = useUiLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [displayName, setDisplayName] = useState("User");
  const [handle, setHandle] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    if (!isOpen || !isAuthenticated) return;
    const controller = new AbortController();
    checkCourseStaff(controller.signal)
      .then(r => setStaff(r.ok)).catch(() => {});
    return () => controller.abort();
  }, [isOpen, isAuthenticated]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const loadUser = async () => {
      const user = await readBrowserSessionUser();
      if (!user) {
        setIsAuthenticated(false);
        setDisplayName(t("profile.guest"));
        setHandle(null);
        setAvatarUrl(null);
        return;
      }

      const meta = user.user_metadata ?? {};
      const identities =
        "identities" in user && Array.isArray(user.identities) ? user.identities : [];
      const identity = identities.find((item) => item.identity_data)?.identity_data ?? {};
      const name =
        meta.full_name ||
        meta.name ||
        meta.user_name ||
        identity.full_name ||
        identity.name ||
        user.email ||
        "User";
      setIsAuthenticated(true);
      setDisplayName(name);
      setHandle(user.email ? `@${user.email.split("@")[0]}` : null);
      const identityAvatar =
        identity.avatar_url || identity.picture || null;
      const fallbackIdentityAvatar =
        identities
          .map((item) => item.identity_data?.avatar_url || item.identity_data?.picture)
          .find((value) => Boolean(value)) || null;

      setAvatarUrl(
        meta.avatar_url ||
          meta.picture ||
          identityAvatar ||
          fallbackIdentityAvatar ||
          null,
      );
    };

    loadUser();
  }, [t]);

  const handleLogout = async () => {
    clearLocalAccountData();
    await signOut();
    onNavigate?.();
    setIsOpen(false);
    setIsAuthenticated(false);
    setDisplayName(t("profile.guest"));
    setHandle(null);
    setAvatarUrl(null);
    router.push("/?logged_out=1");
    router.refresh();
  };

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase())
    .join("");
  const useInitialsAvatar =
    pathname.startsWith("/train/rating-sparring/atomic") ||
    pathname.startsWith("/dev/atomic-rating-sparring-session");
  const profileTextClassName = `inline-block min-w-0 overflow-hidden truncate text-sm text-white/80 transition-[width,margin,opacity,transform] duration-300 ${
    textVisible
      ? "-ml-2 w-[150px] opacity-100 translate-x-0"
      : "ml-0 w-0 pointer-events-none opacity-0 -translate-x-1"
  }`;

  return (
    <div ref={dropdownRef} className="relative"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        event.preventDefault();
        setIsOpen(false);
        dropdownRef.current?.querySelector("button")?.focus();
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      <button
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`flex h-11 w-full items-center overflow-hidden rounded-md transition-colors hover:bg-white/5 ${
          isCollapsed ? "justify-center p-2" : "justify-start pl-[18px] pr-2"
        }`}
      >
        {avatarUrl && !useInitialsAvatar ? (
          <Image
            src={avatarUrl}
            alt={displayName}
            width={28}
            height={28}
            className="w-7 h-7 rounded-full object-cover flex-shrink-0"
            onError={() => setAvatarUrl(null)}
            unoptimized
          />
        ) : (
          <div className="w-7 h-7 rounded-full bg-[#8b5a2b] flex items-center justify-center text-white text-xs font-medium flex-shrink-0">
            {initials || "U"}
          </div>
        )}
        <span className={profileTextClassName}>{displayName}</span>
      </button>

      {isOpen && (
        <div
          className={`absolute bottom-full mb-2 w-56 bg-[#28221d] border border-white/10 rounded-lg shadow-xl overflow-hidden z-50 ${
            isCollapsed ? "left-full ml-2 bottom-0 mb-0" : "left-0"
          }`}
        >
          {/* User Info */}
          <div className="px-4 py-3 border-b border-white/10">
            <p className="text-white text-sm font-medium">{displayName}</p>
            {handle && <p className="text-white/50 text-xs">{handle}</p>}
          </div>

          {isAuthenticated ? (
            <>
              {staff && <Link href="/admin" className="block px-4 py-2 text-sm text-club-200 hover:bg-white/5" onClick={() => setIsOpen(false)}>Course Studio</Link>}
              {/* Menu Items */}
              <div className="py-1">
                <Link
                  href="/settings"
                  onClick={() => {
                    onNavigate?.();
                    setIsOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-white/80 hover:bg-white/5 text-sm transition-colors"
                >
                  <Settings size={16} className="text-white/60" />
                  <span>{t("profile.settings")}</span>
                </Link>
              </div>

              {/* Logout */}
              <div className="border-t border-white/10 py-1">
                <button
                  type="button"
                  onClick={() => {
                    void handleLogout();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-white/80 hover:bg-white/5 text-sm transition-colors"
                >
                  <LogOut size={16} className="text-white/60" />
                  <span>{t("profile.log_out")}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="py-1">
              <a
                href="/auth/login"
                onClick={() => {
                  onNavigate?.();
                  setIsOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2 text-white/80 hover:bg-white/5 text-sm transition-colors"
              >
                <span>{t("profile.log_in")}</span>
              </a>
              <a
                href="/auth/sign-up"
                onClick={() => {
                  onNavigate?.();
                  setIsOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-2 text-white/80 hover:bg-white/5 text-sm transition-colors"
              >
                <span>{t("profile.sign_up")}</span>
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
