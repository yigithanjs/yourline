"use client";

import { Info, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";

type ModeBriefProps = {
  eyebrow?: string;
  title: string;
  children: string;
  dismissed?: boolean;
  onDismiss?: () => void;
  onRestore?: () => void;
  showRestoreBubble?: boolean;
  className?: string;
  expandedClassName?: string;
  collapsedClassName?: string;
  restoreClassName?: string;
};

function storageKeyFor(title: string) {
  return `yourline.modeBrief.${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.dismissed.v1`;
}

const MODE_BRIEF_EVENT = "yourline:mode-brief";

export function useModeBriefDisclosure(title: string) {
  const storageKey = useMemo(() => storageKeyFor(title), [title]);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(storageKey) === "1");
    } catch {
      setDismissed(false);
    }

    const handleBriefEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ dismissed: boolean; storageKey: string }>).detail;
      if (detail?.storageKey === storageKey) {
        setDismissed(detail.dismissed);
      }
    };

    window.addEventListener(MODE_BRIEF_EVENT, handleBriefEvent);
    return () => {
      window.removeEventListener(MODE_BRIEF_EVENT, handleBriefEvent);
    };
  }, [storageKey]);

  const setBriefDismissed = (value: boolean) => {
    setDismissed(value);
    try {
      if (value) {
        window.localStorage.setItem(storageKey, "1");
      } else {
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      // Preference only.
    }

    window.dispatchEvent(
      new CustomEvent(MODE_BRIEF_EVENT, {
        detail: {
          dismissed: value,
          storageKey,
        },
      }),
    );
  };

  return {
    dismissed,
    dismiss: () => setBriefDismissed(true),
    restore: () => setBriefDismissed(false),
  };
}

export function ModeBriefRestoreBubble({
  title,
  dismissed,
  onRestore,
  className = "",
}: {
  title: string;
  dismissed: boolean;
  onRestore: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onRestore}
      className={`inline-flex h-9 min-w-9 items-center justify-center gap-2 rounded-full border border-emerald-300/20 bg-[#10171a] px-3 text-xs font-black text-emerald-100 shadow-[0_12px_32px_rgba(0,0,0,0.2)] transition-[opacity,transform,background-color] duration-300 ease-out hover:bg-white/[0.04] ${
        dismissed
          ? "scale-100 translate-x-0 translate-y-0 opacity-100"
          : "pointer-events-none h-0 scale-90 translate-x-1 translate-y-2 overflow-hidden border-0 px-0 opacity-0"
      } ${className}`}
      aria-label={`Show ${title} explanation`}
      title={`Show ${title} explanation`}
    >
      <Info className="h-4 w-4" aria-hidden="true" />
      <span className="sr-only">{title}</span>
    </button>
  );
}

export function ModeBrief({
  eyebrow = "Train decision-making from real chess games",
  title,
  children,
  dismissed,
  onDismiss,
  onRestore,
  showRestoreBubble = true,
  className,
  expandedClassName,
  collapsedClassName,
  restoreClassName,
}: ModeBriefProps) {
  const descriptionId = useId();
  const internalDisclosure = useModeBriefDisclosure(title);
  const isDismissed = dismissed ?? internalDisclosure.dismissed;
  const dismissBrief = onDismiss ?? internalDisclosure.dismiss;
  const restoreBrief = onRestore ?? internalDisclosure.restore;

  return (
    <div
      className={`transition-[margin] duration-300 ease-out ${
        isDismissed ? collapsedClassName ?? "" : expandedClassName ?? ""
      } ${className ?? ""}`}
    >
      <div
        className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-out ${
          isDismissed
            ? "grid-rows-[0fr] -translate-y-1 opacity-0"
            : "grid-rows-[1fr] translate-y-0 opacity-100"
        }`}
      >
        <section
          className="min-h-0 overflow-hidden rounded-xl border border-emerald-300/15 bg-[#10171a] px-4 py-3 text-white shadow-[0_14px_42px_rgba(0,0,0,0.16)] sm:px-5 sm:py-4"
          aria-labelledby={descriptionId}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-300/80">
                {eyebrow}
              </p>
              <div className="mt-2 flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-3">
                <h2 id={descriptionId} className="text-base font-black text-white">
                  {title}
                </h2>
                <p className="max-w-3xl text-sm leading-6 text-white/62">
                  {children}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissBrief}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/10 bg-transparent text-white/55 transition-colors hover:bg-white/[0.04] hover:text-white"
              aria-label={`Hide ${title} explanation`}
              title={`Hide ${title} explanation`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      {showRestoreBubble ? (
        <ModeBriefRestoreBubble
          title={title}
          dismissed={isDismissed}
          onRestore={restoreBrief}
          className={`mt-1 ${restoreClassName ?? ""}`}
        />
      ) : null}
    </div>
  );
}
