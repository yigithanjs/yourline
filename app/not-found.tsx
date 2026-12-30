import Link from "next/link";
import { ClubPrint } from "@/components/train/club-print";
import "@/components/train/match-sparring.css";
export default function NotFoundPage() {
  return (
    <main className="rs match">
      <div className="rsSetup">
        <ClubPrint kind="review" />
        <section className="setupCopy">
          <small>404</small>
          <h1>This line ends here</h1>
          <p>We couldn’t find that page.</p>
          <Link className="rsStart mt-7" href="/dashboard">
            Back to Mastery Path
          </Link>
        </section>
      </div>
    </main>
  );
}
