"use client";

import { useEffect, useState } from "react";
import { HelpCircle, X } from "lucide-react";

const HOW_IT_WORKS_DISMISSED_KEY = "yourline.howItWorks.dismissed.v1";
const HOW_IT_WORKS_LAYOUT_CHANGE_EVENT = "dashboard:how-it-works-layout-change";

function readDismissed(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(HOW_IT_WORKS_DISMISSED_KEY) === "true";
}

function writeDismissed(value: boolean): void {
  if (typeof window === "undefined") return;
  if (value) {
    window.localStorage.setItem(HOW_IT_WORKS_DISMISSED_KEY, "true");
    window.dispatchEvent(new CustomEvent(HOW_IT_WORKS_LAYOUT_CHANGE_EVENT));
    return;
  }
  window.localStorage.removeItem(HOW_IT_WORKS_DISMISSED_KEY);
  window.dispatchEvent(new CustomEvent(HOW_IT_WORKS_LAYOUT_CHANGE_EVENT));
}

export function HowItWorksFloat() {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(readDismissed());
  }, []);

  if (dismissed) {
    return (
      <button
        type="button"
        onClick={() => {
          writeDismissed(false);
          setDismissed(false);
        }}
        data-how-it-works-float="true"
        className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full border border-[#dcb36d]/28 bg-[rgba(12,17,23,0.96)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#f2deba] shadow-[0_14px_34px_rgba(0,0,0,0.5)] hover:bg-[rgba(16,22,29,0.98)]"
      >
        <HelpCircle size={14} />
        Training method
      </button>
    );
  }

  return (
    <aside
      data-how-it-works-float="true"
      className="fixed right-5 bottom-5 z-40 w-[min(90vw,360px)] rounded-[26px] border border-[#dcb36d]/24 bg-[linear-gradient(145deg,rgba(48,34,20,0.94),rgba(11,24,27,0.98)_45%,rgba(10,12,15,0.99)_100%)] p-4 shadow-[0_18px_56px_rgba(0,0,0,0.62)] backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={() => {
          writeDismissed(true);
          setDismissed(true);
        }}
        className="absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/18 bg-black/25 text-white/72 hover:bg-black/45 hover:text-white"
        aria-label="Close how it works panel"
      >
        <X size={14} />
      </button>

      <p className="text-[11px] uppercase tracking-[0.14em] text-[#dcb36d]">How this path works</p>
      <h3 className="mt-2 pr-8 text-base font-semibold text-white">Real-game decisions before any reveal</h3>
      <p className="mt-2 text-sm leading-6 text-white/84">
        yourline starts with commitment. You enter a real middlegame, play your own continuation,
        then compare it with the historical line only after the decision is made.
      </p>
      <ul className="mt-3 space-y-1.5 text-xs text-white/78">
        <li>1. Play the position blind.</li>
        <li>2. Read your score and the master reference separately.</li>
        <li>3. Use reveal to study both history and engine context.</li>
      </ul>
    </aside>
  );
}
