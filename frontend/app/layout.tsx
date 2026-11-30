import type { Metadata, Viewport } from "next";
import { Geist_Mono, Libre_Caslon_Text, Libre_Franklin, Source_Serif_4, UnifrakturCook } from "next/font/google";
import type { ReactNode } from "react";

import { BackToTop } from "@/components/BackToTop";
import { JsonLd } from "@/components/JsonLd";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Toaster } from "@/components/Toaster";
import { Tracker } from "@/components/analytics/Tracker";

import { OPEN_GRAPH_DEFAULTS, twitterCard } from "@/lib/metadata";
import { SITE_DESCRIPTION, SITE_NAME, siteUrl } from "@/lib/site";
import { siteGraph } from "@/lib/structured-data";
import { THEME_SCRIPT } from "@/lib/theme-script";

import "./globals.css";

// Self-hosted at build time by next/font: no render-blocking third-party CSS.
// Nameplate: blackletter, used only for the masthead wordmarks.
const nameplate = UnifrakturCook({
  weight: "700",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-nameplate"
});

// Headlines: Libre Caslon Text Bold.
const display = Libre_Caslon_Text({
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display"
});

// Reading text: Source Serif 4 has an optical-size axis tuned for long-form.
const serif = Source_Serif_4({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-serif"
});

// Labels, navigation and buttons.
const sans = Libre_Franklin({ subsets: ["latin"], display: "swap", variable: "--font-sans" });
// Repo cards only: not worth a preload request competing with the headline fonts.
const mono = Geist_Mono({ subsets: ["latin"], display: "swap", variable: "--font-mono", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: SITE_NAME,
    template: `%s · ${SITE_NAME}`
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    ...OPEN_GRAPH_DEFAULTS,
    type: "website",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: "/"
  },
  twitter: twitterCard(SITE_NAME, SITE_DESCRIPTION),
  verification: { google: "rxzsqvGPBeVff_3pXJ2EEKPBVdR4X72IUB1HJNyAxbA" }
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a"
};


export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${nameplate.variable} ${display.variable} ${serif.variable} ${sans.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <JsonLd data={siteGraph()} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
        >
          Skip to content
        </a>
        <SmoothScroll>{children}</SmoothScroll>
        <BackToTop />
        <Toaster />
        <Tracker />
      </body>
    </html>
  );
}
