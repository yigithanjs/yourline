"use client";

import { useEffect, useState } from "react";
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
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PENDING_SIGNUP_EMAIL_KEY = "yourline.pending-signup-email.v1";
const RESEND_COOLDOWN_SECONDS = 60;

export function SignUpSuccessCard() {
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"), "/dashboard");
  const [email, setEmail] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    try {
      setEmail(window.sessionStorage.getItem(PENDING_SIGNUP_EMAIL_KEY) ?? "");
    } catch {
      // The field remains editable when browser storage is unavailable.
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function resendConfirmation() {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || cooldown > 0 || isSending) return;
    setIsSending(true);
    setStatus(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (error) throw error;
      setStatus("If that address has a pending signup, a new confirmation email is on its way.");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setStatus(
        error instanceof Error && error.message.toLowerCase().includes("rate")
          ? "Please wait before requesting another email."
          : "The email could not be sent right now. Please try again shortly.",
      );
    } finally {
      setIsSending(false);
    }
  }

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
            <div className="mt-5 grid gap-2">
              <Label htmlFor="confirmation-email" className="text-white/75">
                Email address
              </Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="confirmation-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="border-white/15 bg-[#0d0d0d] text-white placeholder:text-white/35"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void resendConfirmation()}
                  disabled={!email.trim() || isSending || cooldown > 0}
                  className="shrink-0 border-white/20 bg-white/5 text-white hover:bg-white/10"
                >
                  {isSending
                    ? "Sending..."
                    : cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : "Resend email"}
                </Button>
              </div>
              {status ? <p className="text-xs leading-5 text-white/60">{status}</p> : null}
            </div>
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
