"use client";

import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/auth-next-path";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  MARKETING_CONSENT_VERSION,
  recordActivationMilestone,
  recordLocalMarketingConsent,
} from "@/lib/activation-milestones";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export function SignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"), "/dashboard");

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    if (password !== repeatPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    recordActivationMilestone("signup_started");
    recordLocalMarketingConsent(marketingConsent, "email_signup");

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm?next=${encodeURIComponent(nextPath)}`,
          data: marketingConsent
            ? {
                marketing_consent: true,
                marketing_consent_at: new Date().toISOString(),
                marketing_consent_version: MARKETING_CONSENT_VERSION,
              }
            : undefined,
        },
      });
      if (error) throw error;
      try {
        window.sessionStorage.setItem("yourline.pending-signup-email.v1", email.trim());
      } catch {
        // The success screen also accepts the address manually.
      }
      router.push(`/auth/sign-up-success?next=${encodeURIComponent(nextPath)}`);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    const supabase = createClient();
    setIsLoading(true);
    setError(null);
    recordActivationMilestone("signup_started");
    recordLocalMarketingConsent(marketingConsent, "google_signup");

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });

    if (error) {
      setError(error.message);
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="border-white/15 bg-[#121212]/95 shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
        <CardHeader>
          <CardTitle className="text-2xl text-white">Create your account</CardTitle>
          <CardDescription className="text-white/70">
            Start your Mastery Path and sync progress across devices.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSignUp}>
            <div className="flex flex-col gap-6">
              <Button
                type="button"
                variant="outline"
                className="w-full border-white/20 bg-white/5 text-white hover:bg-white/10"
                onClick={handleGoogleSignIn}
                disabled={isLoading}
              >
                Continue with Google
              </Button>
              <div className="grid gap-2">
                <Label htmlFor="email" className="text-white/85">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="border-white/15 bg-[#0d0d0d] text-white placeholder:text-white/35"
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="password" className="text-white/85">Password</Label>
                </div>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="border-white/15 bg-[#0d0d0d] text-white"
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="repeat-password" className="text-white/85">Repeat Password</Label>
                </div>
                <Input
                  id="repeat-password"
                  type="password"
                  required
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                  className="border-white/15 bg-[#0d0d0d] text-white"
                />
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-md border border-white/10 bg-white/[0.03] px-3 py-3 text-sm text-white/75">
                <Checkbox
                  checked={marketingConsent}
                  onCheckedChange={(checked) => setMarketingConsent(checked === true)}
                  className="mt-0.5 border-white/30 data-[state=checked]:border-emerald-400 data-[state=checked]:bg-emerald-400 data-[state=checked]:text-black"
                  aria-label="Receive occasional product updates"
                />
                <span>
                  Email me occasional Yourline product updates. Optional, and I can
                  unsubscribe at any time.
                </span>
              </label>
              {error && <p className="text-sm text-red-300">{error}</p>}
              <Button
                type="submit"
                className="w-full bg-emerald-500 text-black font-semibold hover:bg-emerald-400"
                disabled={isLoading}
              >
                {isLoading ? "Creating an account..." : "Sign up"}
              </Button>
            </div>
            <div className="mt-4 text-center text-sm text-white/70">
              Already have an account?{" "}
              <Link
                href={`/auth/login?next=${encodeURIComponent(nextPath)}`}
                className="text-emerald-200 underline underline-offset-4"
              >
                Login
              </Link>
            </div>
            <p className="mt-4 text-center text-xs leading-5 text-white/45">
              By creating an account, you agree to the{" "}
              <Link href="/terms" className="text-white/65 underline underline-offset-4">
                Terms
              </Link>{" "}
              and acknowledge the{" "}
              <Link href="/privacy" className="text-white/65 underline underline-offset-4">
                Privacy Policy
              </Link>
              .
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
