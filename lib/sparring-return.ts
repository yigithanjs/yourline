"use client";
import { useEffect, useEffectEvent } from "react";
import { readBrowserSessionUser } from "@/lib/auth/browser-client";

type Mode = "standard" | "atomic" | "crazyhouse";
const key = (mode: Mode) => "yourline.sparring.pending." + mode;
const ttl = 30 * 60_000;

// Only a newly generated public Lichess set can travel through sign-in.
// Keep the positions in this tab, never in the URL or the OAuth request.
export function sparringLogin(mode: Mode, set: { id: string }) {
  const path = "/train/rating-sparring" + (mode === "standard" ? "" : "/" + mode);
  try {
    sessionStorage.setItem(key(mode), JSON.stringify({ created: Date.now(), set }));
    return "/auth/login?next=" + encodeURIComponent(path + "?prepared=1");
  } catch {
    throw Error("Your browser couldn’t keep this game. Enable site storage and try again.");
  }
}

export async function resumeSparring<T extends { id: string }>(
  mode: Mode,
  signal: AbortSignal,
  save: (set: T) => Promise<void>,
  owner?: string | null,
): Promise<T | null> {
  const url = new URL(window.location.href);
  if (url.searchParams.get("prepared") !== "1") return null;
  const user = await readBrowserSessionUser();
  if (!user || signal.aborted) return null;
  if (owner !== undefined && user.id !== owner) throw Error("Account changed. Reopen this game after signing in.");
  const raw = sessionStorage.getItem(key(mode));
  let entry;
  try { entry = JSON.parse(raw ?? "null"); } catch {}
  const set = entry?.set;
  const valid = Number.isFinite(entry?.created) && entry.created <= Date.now() && Date.now() - entry.created < ttl &&
    typeof set?.id === "string" && typeof set.title === "string" &&
    (mode === "standard"
      ? set.ratingSparring && Array.isArray(set.positions) && set.positions.length === 4
      : set.metadata?.variant === mode && Array.isArray(set.moments) && set.moments.length === 4);
  if (valid) {
    await save(set);
    if (signal.aborted) return null;
    if ((await readBrowserSessionUser())?.id !== user.id)
      throw Error("Account changed. Reopen your saved game from Recent games.");
  }
  if (signal.aborted || sessionStorage.getItem(key(mode)) !== raw) return null;
  if (window.location.href !== url.href) return null;
  sessionStorage.removeItem(key(mode));
  url.searchParams.delete("prepared");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  if (!valid) throw Error("This game is no longer available. Start a new search.");
  return set;
}

export function useSparringReturn<T extends {id: string}>(
  mode: Mode,
  owner: string | null,
  save: (set: T) => Promise<void>,
  onLoading: () => void,
  onReady: (set: T | null) => void,
  onError: (message: string) => void,
) {
  const restore = useEffectEvent(async (signal: AbortSignal) => {
    onLoading();
    try {
      const set = await resumeSparring<T>(mode, signal, save, owner);
      if (!signal.aborted) onReady(set);
    } catch (error) {
      if (!signal.aborted) onError(error instanceof Error ? error.message : "Could not reopen the game.");
    }
  });
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("prepared") !== "1") return;
    const controller = new AbortController();
    void restore(controller.signal);
    return () => controller.abort();
  }, [mode, owner]);
}
