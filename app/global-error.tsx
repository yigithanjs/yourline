"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/client-error-reporting";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global-error]", error);
    reportClientError("root", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-[#191613] text-[#f3e6ce]">
        <main className="flex min-h-svh items-center justify-center px-5 py-12">
          <section className="w-full max-w-lg border-l border-red-300/30 pl-6 sm:pl-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-red-200/70">
              Application error
            </p>
            <h1 className="mt-2 text-4xl font-serif">Yourline could not load</h1>
            <p className="mt-3 text-sm leading-6 text-white/60">
              Retry once. If the problem continues, refresh the page or contact support.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={reset}
                className="h-10 rounded-full bg-[#b44d31] px-5 text-sm font-semibold text-white"
              >
                Try again
              </button>
              <a
                href="mailto:support@yourline.app?subject=Yourline%20application%20error"
                className="inline-flex h-10 items-center rounded-md border border-white/15 px-4 text-sm text-white/80"
              >
                Contact support
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
