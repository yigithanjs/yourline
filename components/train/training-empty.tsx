import Link from "next/link";
import { ClubPrint } from "./club-print";
import "./match-sparring.css";
export function TrainingEmpty({
  title,
  body,
  retry,
  primaryHref = "/train/rating-sparring",
  primaryLabel = "Start sparring",
}: {
  title: string;
  body: string;
  retry?: () => void;
  primaryHref?: string;
  primaryLabel?: string;
}) {
  return (
    <div className="rs rsLive match">
      <div className="rsSetup">
        <ClubPrint kind="review" />
        <div className="setupCopy">
          <h1 style={{ fontSize: "clamp(34px,3.6vw,56px)" }}>{title}</h1>
          <p>{body}</p>
          <div className="mt-7">
            {retry ? (
              <button className="rsStart" onClick={retry}>
                Retry
              </button>
            ) : (
              <Link className="rsStart" href={primaryHref}>
                {primaryLabel}
              </Link>
            )}
          </div>
          <small>
            <Link href="/review-lab">Back to Review Lab</Link>
          </small>
        </div>
      </div>
    </div>
  );
}
