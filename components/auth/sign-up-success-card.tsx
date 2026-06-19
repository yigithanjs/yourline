"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { sanitizeNextPath } from "@/lib/auth-next-path";

export function SignUpSuccessCard() {
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"), "/dashboard");

  return (
    <div className="w-full max-w-md">
      <div className="flex flex-col gap-6">
        <Card className="border-white/15 bg-[#121212]/95 shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
          <CardHeader>
            <CardTitle className="text-2xl text-white">
              Check your inbox
            </CardTitle>
            <CardDescription className="text-white/70">
              Confirm your email to activate your account
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-white/75">
              You&apos;re almost in. Open the verification email, confirm your
              address, then sign in to continue.
            </p>
            <Link
              href={`/auth/login?next=${encodeURIComponent(nextPath)}`}
              className="mt-5 inline-flex items-center justify-center rounded-md border border-emerald-300/30 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 hover:bg-emerald-500/30"
            >
              Back to login
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
