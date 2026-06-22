"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, Unlink } from "lucide-react";

type LichessLinkedAccount = {
  connected_at: string;
  lichess_id: string;
  profile_url: string;
  username: string;
};

type LichessAccountResponse =
  | { account: LichessLinkedAccount | null }
  | { error: string };

function messageForStatus(status: string | null): { tone: "success" | "error"; text: string } | null {
  if (!status) return null;
  if (status === "connected") {
    return { tone: "success", text: "Lichess account connected." };
  }
  if (status === "already_linked") {
    return {
      tone: "error",
      text: "That Lichess account is already connected to another Yourline account.",
    };
  }
  if (status === "denied") {
    return { tone: "error", text: "Lichess connection was cancelled." };
  }
  return { tone: "error", text: "Could not connect Lichess. Please try again." };
}

export function LichessAccountCard() {
  const [account, setAccount] = useState<LichessLinkedAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const statusMessage = useMemo(() => {
    if (typeof window === "undefined") return null;
    return messageForStatus(new URLSearchParams(window.location.search).get("lichess"));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/auth/lichess/account", {
          cache: "no-store",
        });
        const payload = (await response.json()) as LichessAccountResponse;
        if (!response.ok || "error" in payload) {
          throw new Error("error" in payload ? payload.error : "Could not load Lichess account.");
        }
        if (!cancelled) setAccount(payload.account);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Could not load Lichess account.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const connectHref = `/api/auth/lichess/start?next=${encodeURIComponent("/settings")}`;

  async function disconnect() {
    setDisconnecting(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/lichess/account", {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not disconnect Lichess account.");
      setAccount(null);
    } catch (disconnectError) {
      setError(
        disconnectError instanceof Error
          ? disconnectError.message
          : "Could not disconnect Lichess account.",
      );
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <section className="rounded-md border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-200/70">
            Account linking
          </div>
          <h2 className="mt-1 text-base font-semibold text-white">Lichess</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">
            Connect your Lichess account to make game import smoother. Your Yourline
            progress stays attached to this account.
          </p>
        </div>

        {loading ? (
          <div className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-4 text-sm text-white/70">
            <Loader2 className="h-4 w-4 animate-spin" />
            Checking
          </div>
        ) : account ? (
          <button
            type="button"
            onClick={() => void disconnect()}
            disabled={disconnecting}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-red-300/25 bg-red-500/10 px-4 text-sm font-medium text-red-100 hover:bg-red-500/15 disabled:opacity-60"
          >
            {disconnecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlink size={16} />}
            Disconnect
          </button>
        ) : (
          <a
            href={connectHref}
            className="inline-flex h-10 items-center justify-center rounded-md bg-emerald-400 px-4 text-sm font-semibold text-black hover:bg-emerald-300"
          >
            Connect Lichess
          </a>
        )}
      </div>

      {statusMessage ? (
        <p
          className={`mt-4 rounded-md border px-3 py-2 text-sm ${
            statusMessage.tone === "success"
              ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-100"
              : "border-red-300/25 bg-red-500/10 text-red-100"
          }`}
        >
          {statusMessage.text}
        </p>
      ) : null}

      {error ? (
        <p className="mt-4 rounded-md border border-red-300/25 bg-red-500/10 px-3 py-2 text-sm text-red-100">
          {error}
        </p>
      ) : null}

      {!loading && account ? (
        <div className="mt-4 rounded-md border border-white/10 bg-[#101010] px-4 py-3">
          <div className="text-xs uppercase tracking-[0.12em] text-white/45">Connected as</div>
          <a
            href={account.profile_url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-2 text-lg font-semibold text-emerald-200 hover:text-emerald-100"
          >
            {account.username}
            <ExternalLink size={15} />
          </a>
        </div>
      ) : null}
    </section>
  );
}
