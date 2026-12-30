"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { ClubPrint } from "@/components/train/club-print";
import "@/components/train/match-sparring.css";
import { useDashboardTrainingData } from "@/components/dashboard/training-data-provider";
import { getStatsSummary } from "@/lib/stats-summary";

function formatLastTrained(createdAt: number | null): string {
  if (!createdAt) return "No sessions yet";
  return new Date(createdAt).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

export function StatsCoreCard() {
  const {
    authResolved,
    reviewsOffline,
    retryReviews,
    sessions,
    localSessionTotal,
    dailyQuestHistory,
    cloudProgressCounters,
    srsCounts,
    refreshedAt,
  } = useDashboardTrainingData();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const summary = useMemo(
    () =>
      getStatsSummary(
        {
          sessions: hydrated ? sessions : [],
          localSessionTotal: hydrated ? localSessionTotal : 0,
          dailyQuestHistory: hydrated ? dailyQuestHistory : { days: {} },
          cloudProgressCounters: hydrated ? cloudProgressCounters : null,
        },
        refreshedAt,
      ),
    [
      hydrated,
      sessions,
      localSessionTotal,
      dailyQuestHistory,
      cloudProgressCounters,
      refreshedAt,
    ],
  );

  return (
    <ReviewHome
      ready={hydrated && authResolved !== false}
      srsCounts={srsCounts}
      retryReviews={reviewsOffline ? retryReviews : undefined}
      summary={summary}
    />
  );
}
export function ReviewHome({
  ready: hydrated,
  retryReviews,
  srsCounts,
  summary,
}: {
  ready: boolean;
  retryReviews?: () => void;
  srsCounts: Pick<
    ReturnType<typeof useDashboardTrainingData>["srsCounts"],
    "activeDue" | "activeTotal" | "fixedDue" | "fixedTotal"
  >;
  summary: Pick<
    ReturnType<typeof getStatsSummary>,
    "totalSessions" | "latestSessionAt"
  >;
}) {
  const { activeDue, activeTotal, fixedDue, fixedTotal } = srsCounts;
  const count = activeDue || fixedDue;
  function href(mode: "active" | "fixed", limit: number) {
    return (
      "/train/review-due?mode=" +
      mode +
      "&limit=" +
      limit +
      "&source=review_lab"
    );
  }
  return (
    <div className="rs match rsLive">
      <div className="rsSetup">
        <ClubPrint kind="review" />
        <div className="setupCopy">
          <h1>Review Lab</h1>
          <p>
            {!hydrated
              ? "Checking your reviews…"
              : activeDue
                ? "Try one position from an earlier session. See what you’d play today."
                : fixedDue
                  ? "You solved this one before. Can you still find the idea?"
                  : retryReviews
                    ? "Couldn’t check your saved reviews. Try again when you’re connected."
                  : activeTotal + fixedTotal
                    ? "You’re caught up. Your next review will appear here when it’s due."
                    : "You’re caught up. Positions to revisit will appear here after you train."}
          </p>
          {hydrated && (
            <div className="mt-8">
              {count ? (
                <Link
                  className="rsStart"
                  href={href(activeDue ? "active" : "fixed", 1)}
                >
                  Review one position <ArrowRight size={18} />
                </Link>
              ) : retryReviews ? (
                <button type="button" className="rsStart" onClick={retryReviews}>Retry</button>
              ) : (
                <Link className="rsStart" href="/train/rating-sparring">
                  Start sparring <ArrowRight size={18} />
                </Link>
              )}
            </div>
          )}
          {hydrated && (!retryReviews || count > 0) && (
            <details className="clubDetails">
              <summary>Review history{count ? " & options" : ""}</summary>
              <dl>
                {[
                  ["Active Weaknesses", activeTotal],
                  ["Fixed Weaknesses", fixedTotal],
                  ["Total sessions", summary.totalSessions],
                  ["Last trained", formatLastTrained(summary.latestSessionAt)],
                ].map(([name, n]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{n}</dd>
                  </div>
                ))}
              </dl>
              {activeDue > 0 && (
                <>
                  <small>Longer sessions · {activeDue} due</small>
                  <div className="flex flex-wrap gap-3 mt-2">
                    {[3, 6, 10].map((n) => (
                      <Link key={n} href={href("active", n)}>
                        {n} positions
                      </Link>
                    ))}
                  </div>
                </>
              )}
              <small>Spaced repetition · {fixedDue} due</small>
              {fixedDue > 0 && (
                <Link href={href("fixed", 5)}>Revisit solved positions</Link>
              )}
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
