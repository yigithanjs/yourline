import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Analytics } from "@vercel/analytics/next";
import { UiLocaleProvider } from "@/components/ui-locale-provider";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site-config";
import "./globals.css";
import "./club.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: "yourline | Decision Training from Master Games",
    template: "%s | yourline",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "chess training",
    "guess the move",
    "chess analysis",
    "chess decision training",
    "Lichess game training",
  ],
  creator: SITE_NAME,
  openGraph: {
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
    title: "yourline | Decision Training from Master Games",
    type: "website",
    url: "/dashboard",
  },
  twitter: {
    card: "summary_large_image",
    description: SITE_DESCRIPTION,
    title: "yourline | Decision Training from Master Games",
  },
  icons: {
    icon: "/icon.png",
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
  robots: {
    follow: true,
    index: true,
  },
};

const nunito = Nunito({
  variable: "--font-nunito",
  display: "swap",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

const shouldRenderAnalytics =
  process.env.NODE_ENV === "production" && Boolean(process.env.VERCEL);

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <body className={`${nunito.className} antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <UiLocaleProvider>
            {children}
            {shouldRenderAnalytics ? <Analytics /> : null}
          </UiLocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
