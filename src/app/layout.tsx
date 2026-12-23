import { Suspense } from "react";
import { SymbolNavigationObserver } from "@/components/options/symbol-navigation-observer";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { FloatingAi } from "@/components/floating-ai";
import { RegisterSw } from "@/components/register-sw";
import { adsenseClient } from "@/lib/monetization/slots";
import "./globals.css";

const ADSENSE_CLIENT = adsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT);
const GTM_ID = "GTM-TFM3GF37";
const GA_MEASUREMENT_ID = "G-WRVRR5PCWY";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://tradehaxai.tech"),
  title: { default: "TradeHax AI: free options flow, dark pool, gamma and insider intelligence", template: "%s · TradeHax AI" },
  description:
    "Institutional market intelligence for retail traders: unusual options flow, dark-pool prints, dealer gamma levels, insider and Congress trades, and AI market analysis. Free to use, Pro optional. Delayed public data, clearly labeled. Not investment advice.",
  // "./" resolves to each route, so every page gets its own canonical URL.
  alternates: { canonical: "./" },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "TradeHax AI",
    description: "Institutional market intelligence for retail traders. Free options flow, gamma, dark pool and insider data.",
    siteName: "TradeHax AI",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "TradeHax AI",
    description: "Institutional market intelligence for retail traders. Free options flow, gamma, dark pool and insider data.",
  },
  ...(process.env.NEXT_PUBLIC_GSC_VERIFICATION?.trim()
    ? { verification: { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION.trim() } }
    : {}),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} dark h-full antialiased`}
    >
      <head>
        {/* Google Tag Manager */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`,
          }}
        />
        {/* GA4 — direct so Analytics gets hits even if GTM container tags are not published yet */}
        <script async src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_MEASUREMENT_ID}');`,
          }}
        />
        {ADSENSE_CLIENT ? (
          <>
            <meta name="google-adsense-account" content={ADSENSE_CLIENT} />
            {/* Site-wide AdSense loader: required in <head> for ownership verification and Auto ads. */}
            <script async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`} crossOrigin="anonymous" />
          </>
        ) : null}
      </head>
      <body className="min-h-full pb-16 md:pb-0">
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        {/* Returning visitors (a saved watchlist) land on their desk instead of the marketing hero. Runs before paint, so no layout shift. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('tradehax.watchlist'))document.documentElement.dataset.returning='1'}catch(e){}" }} />
        {/* Pro members: hide ad slots before paint from the cached plan (24 h); the API re-checks after load. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var p=JSON.parse(localStorage.getItem('tradehax.plan')||'null');if(p&&p.plan==='pro'&&p.until>Date.now())document.documentElement.dataset.plan='pro'}catch(e){}" }} />
        <RegisterSw />
        <Suspense fallback={null}><SymbolNavigationObserver /></Suspense>
        <FloatingAi />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "TradeHax AI",
              applicationCategory: "FinanceApplication",
              operatingSystem: "Web",
              offers: [
                { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
                { "@type": "Offer", name: "Pro monthly", price: "29", priceCurrency: "USD", url: "https://tradehaxai.tech/plans/" },
                { "@type": "Offer", name: "Pro annual", price: "249", priceCurrency: "USD", url: "https://tradehaxai.tech/plans/" },
              ],
              url: "https://tradehaxai.tech",
            }),
          }}
        />
        {children}
      </body>
    </html>
  );
}
