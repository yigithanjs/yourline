import Image from "next/image";
import Link from "next/link";
import { Duel } from "@/components/train/match-illustration";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="club clubAccount">
      <Link href="/dashboard" className="clubHome">
        <Image src="/icon.png" alt="" width={34} height={34} />
        yourline
      </Link>
      <div className="accountPage">
        <Duel />
        <div className="accountForm">{children}</div>
      </div>
      <footer>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </footer>
    </main>
  );
}
