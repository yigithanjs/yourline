"use client";

import { useEffect, useState } from "react";
import {
  Download,
  Flag,
  Loader2,
  Mail,
  Trash2,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  clearLocalActivationState,
  updateMarketingConsent,
} from "@/lib/activation-milestones";
import { clearLocalAccountData } from "@/lib/local-account-storage";
import { readBrowserSessionUser } from "@/lib/browser-auth-session";
import { createClient } from "@/lib/supabase/client";

function downloadResponseBlob(response: Response, blob: Blob): void {
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? "yourline-cloud-data.json";
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function AccountDataControls() {
  const [email, setEmail] = useState("");
  const [hasAccount, setHasAccount] = useState<boolean | null>(null);
  const [marketingEnabled, setMarketingEnabled] = useState(false);
  const [preferenceLoading, setPreferenceLoading] = useState(true);
  const [preferenceSaving, setPreferenceSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const user = await readBrowserSessionUser();
      if (!user || cancelled) {
        if (!cancelled) {
          setHasAccount(false);
          setPreferenceLoading(false);
        }
        return;
      }
      setHasAccount(true);
      setEmail(user.email ?? "");

      const supabase = createClient();
      const { data, error } = await supabase
        .from("user_activation")
        .select("marketing_consent_at, marketing_consent_withdrawn_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (!error) {
        setMarketingEnabled(
          Boolean(data?.marketing_consent_at) && !data?.marketing_consent_withdrawn_at,
        );
      }
      setPreferenceLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleMarketingConsent(checked: boolean) {
    if (preferenceSaving) return;
    setPreferenceSaving(true);
    setStatus(null);
    try {
      await updateMarketingConsent(checked);
      setMarketingEnabled(checked);
      setStatus(checked ? "Product update emails enabled." : "Product update emails disabled.");
    } catch {
      setStatus("Could not update email preferences right now.");
    } finally {
      setPreferenceSaving(false);
    }
  }

  async function exportCloudData() {
    if (exporting) return;
    setExporting(true);
    setStatus(null);
    try {
      const response = await fetch("/api/account/export", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not export cloud data.");
      }
      downloadResponseBlob(response, await response.blob());
      setStatus("Cloud data export downloaded.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not export cloud data.");
    } finally {
      setExporting(false);
    }
  }

  async function deleteAccount() {
    if (deleting) return;
    setDeleting(true);
    setStatus(null);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; ok?: boolean }
        | null;
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error ?? "Could not delete the account.");
      }

      clearLocalAccountData();
      clearLocalActivationState();
      const supabase = createClient();
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      window.location.assign("/?account_deleted=1");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not delete the account.");
      setDeleting(false);
    }
  }

  const expectedConfirmation = email || "DELETE";
  const confirmationMatches =
    confirmation.trim().toLowerCase() === expectedConfirmation.trim().toLowerCase();

  return (
    <section className="rounded-md border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Cloud account</p>
      <h3 className="mt-1 text-lg font-semibold text-white">Privacy and account controls</h3>
      <p className="mt-2 text-sm leading-6 text-white/65">
        Export the progress stored with your account, manage product emails, or remove
        your account and cloud data.
      </p>

      <div className="mt-5 divide-y divide-white/10 border-y border-white/10">
        <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-medium text-white">Cloud data export</div>
            <p className="mt-1 text-xs leading-5 text-white/55">
              Downloads account details, synced progress, and linked-account records as JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void exportCloudData()}
            disabled={exporting || hasAccount !== true}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-emerald-300/30 bg-emerald-500/15 px-3 text-sm font-medium text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-60"
          >
            {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            Export cloud data
          </button>
        </div>

        <label className="flex cursor-pointer items-start justify-between gap-4 py-4">
          <span>
            <span className="block text-sm font-medium text-white">Product updates</span>
            <span className="mt-1 block text-xs leading-5 text-white/55">
              Receive occasional Yourline product news. You can withdraw consent here anytime.
            </span>
          </span>
          {preferenceLoading || preferenceSaving ? (
            <Loader2 size={18} className="mt-1 shrink-0 animate-spin text-white/45" />
          ) : (
            <Checkbox
              checked={marketingEnabled}
              onCheckedChange={(checked) => void toggleMarketingConsent(checked === true)}
              disabled={hasAccount !== true}
              className="mt-1 shrink-0 border-white/30 data-[state=checked]:border-emerald-400 data-[state=checked]:bg-emerald-400 data-[state=checked]:text-black"
              aria-label="Receive occasional product updates"
            />
          )}
        </label>

        <div className="py-4">
          <div className="text-sm font-medium text-white">Support and reports</div>
          <p className="mt-1 text-xs leading-5 text-white/55">
            Contact support for account help or send a reproducible problem report.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href="mailto:support@yourline.app?subject=Yourline%20support"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/80 hover:bg-white/10"
            >
              <Mail size={15} />
              Contact support
            </a>
            <a
              href="mailto:support@yourline.app?subject=Yourline%20problem%20report&body=Page%3A%20%0AWhat%20happened%3A%20%0AWhat%20you%20expected%3A%20"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/80 hover:bg-white/10"
            >
              <Flag size={15} />
              Report a problem
            </a>
          </div>
        </div>
      </div>

      <div className="mt-5 border-l-2 border-red-400/35 pl-4">
        <div className="text-sm font-medium text-red-100">Delete account</div>
        <p className="mt-1 text-xs leading-5 text-white/55">
          Permanently removes the account and cloud progress. Export first if you need a copy.
        </p>

        {!deleteOpen ? (
          <button
            type="button"
            onClick={() => {
              setDeleteOpen(true);
              setStatus(null);
            }}
            disabled={hasAccount !== true}
            className="mt-3 inline-flex h-9 items-center gap-2 rounded-md border border-red-300/25 bg-red-500/10 px-3 text-xs font-medium text-red-100 hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={15} />
            Delete account
          </button>
        ) : (
          <div className="mt-3 max-w-xl">
            <label htmlFor="delete-account-confirmation" className="text-xs text-white/65">
              Type <span className="font-semibold text-white">{expectedConfirmation}</span> to confirm
            </label>
            <Input
              id="delete-account-confirmation"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
              className="mt-2 border-red-300/20 bg-[#0d0d0d] text-white"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void deleteAccount()}
                disabled={!confirmationMatches || deleting}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-red-500 px-3 text-xs font-semibold text-white hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                Delete permanently
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteOpen(false);
                  setConfirmation("");
                }}
                disabled={deleting}
                className="h-9 rounded-md border border-white/15 px-3 text-xs font-medium text-white/75 hover:bg-white/5"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {status ? (
        <p className="mt-4 rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-5 text-white/65">
          {status}
        </p>
      ) : null}
      {hasAccount === false ? (
        <p className="mt-4 text-xs leading-5 text-white/55">
          Sign in to export cloud data, change email preferences, or delete an account.
        </p>
      ) : null}
    </section>
  );
}
