"use client";

import Link from "next/link";
import { useUiLocale } from "@/components/ui-locale-provider";
import type { UiLocale } from "@/lib/ui-locale";

const FOOTER_COPY: Record<
  UiLocale,
  { privacy: string; terms: string }
> = {
  en: {
    privacy: "Privacy Policy",
    terms: "Terms of Service",
  },
  tr: {
    privacy: "Gizlilik Politikas\u0131",
    terms: "Hizmet \u015eartlar\u0131",
  },
  fr: {
    privacy: "Politique de confidentialit\u00e9",
    terms: "Conditions d'utilisation",
  },
  hi: {
    privacy: "\u0917\u094b\u092a\u0928\u0940\u092f\u0924\u093e \u0928\u0940\u0924\u093f",
    terms: "\u0938\u0947\u0935\u093e \u0915\u0940 \u0936\u0930\u094d\u0924\u0947\u0902",
  },
};

export function DashboardFooterLinks() {
  const { locale } = useUiLocale();
  const copy = FOOTER_COPY[locale] ?? FOOTER_COPY.en;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Link href="/privacy" className="hover:text-white underline underline-offset-2">
        {copy.privacy}
      </Link>
      <Link href="/terms" className="hover:text-white underline underline-offset-2">
        {copy.terms}
      </Link>
    </div>
  );
}
