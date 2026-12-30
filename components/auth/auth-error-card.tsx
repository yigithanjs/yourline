"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, LogIn, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getConfirmationErrorDetails,
  type ConfirmationErrorDetails,
} from "@/lib/auth-confirmation";

type AuthErrorCardProps = {
  initialError?: string;
  initialErrorCode?: string;
  initialErrorDescription?: string;
  nextPath: string;
};

export function AuthErrorCard({
  initialError,
  initialErrorCode,
  initialErrorDescription,
  nextPath,
}: AuthErrorCardProps) {
  const [details, setDetails] = useState<ConfirmationErrorDetails>(() =>
    getConfirmationErrorDetails(
      initialError,
      initialErrorCode,
      initialErrorDescription,
    ),
  );

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const fragmentError = fragment.get("error");
    const fragmentErrorCode = fragment.get("error_code");
    const fragmentDescription = fragment.get("error_description");

    if (fragmentError || fragmentErrorCode || fragmentDescription) {
      setDetails(
        getConfirmationErrorDetails(
          fragmentError,
          fragmentErrorCode,
          fragmentDescription,
        ),
      );
    }
  }, []);

  const encodedNextPath = encodeURIComponent(nextPath);

  return (
    <Card className="border-white/15 bg-club-panel/95 shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
      <CardHeader className="gap-4">
        <div className="flex size-11 items-center justify-center rounded-md border border-amber-300/25 bg-amber-400/10 text-amber-200">
          <AlertCircle className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <CardTitle role="heading" aria-level={1} className="text-2xl text-white">{details.title}</CardTitle>
          <CardDescription className="leading-6 text-white/65">
            {details.description}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row">
        <Button asChild className="bg-club-500 font-semibold text-black hover:bg-club-400">
          <Link href={`/auth/login?next=${encodedNextPath}`}>
            <LogIn className="size-4" aria-hidden="true" />
            Back to login
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          className="border-white/20 bg-white/5 text-white hover:bg-white/10"
        >
          <Link href={`/auth/sign-up-success?next=${encodedNextPath}`}>
            <Mail className="size-4" aria-hidden="true" />
            Request another email
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
