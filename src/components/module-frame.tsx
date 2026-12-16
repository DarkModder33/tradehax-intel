import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLink } from "@/components/brand";
import { SiteNav } from "@/components/site-nav";
import { LEGAL_LINKS } from "@/components/legal/legal-page";
import { servicesReferralHref } from "@/lib/referrals";

const FOOTER_COLUMNS = [
  { title: "Markets", links: [["/markets/", "Overview"], ["/screener/", "Movers"], ["/map/", "Heatmap"], ["/watchlist/", "Watchlists"], ["/outlook/", "Daily outlook"]] },
  { title: "Flow", links: [["/alerts/", "Smart money alerts"], ["/flow/", "Options flow"], ["/offex/", "Dark pool"], ["/gex/", "Gamma"]] },
  { title: "Intelligence", links: [["/terminal/", "AI Terminal"], ["/news/", "Market news"], ["/tickers/", "Ticker pages"], ["/earnings/", "Earnings"], ["/congress/", "Congress trades"]] },
  { title: "Company", links: [["/about/", "About"], ["/about/methodology/", "Methodology"], ["/plans/", "Pricing"], ["/account/", "Account"], ["/community/", "Community"], ["/learn/", "Education"], ["/status/", "Status"], [servicesReferralHref("company-menu"), "TradeHax services"]] },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-white/[0.06] pt-8 pb-4">
      <div className="grid gap-8 md:grid-cols-[16rem_minmax(0,1fr)]">
        <div>
          <BrandLink size="lg" />
          <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">Institutional market intelligence for retail traders. Free to use, with an optional Pro plan.</p>
          <p className="mt-2 text-[12px]">
            <a href={servicesReferralHref("site-footer")} className="text-gold hover:underline" target="_blank" rel="noopener noreferrer">
              tradehax.net → services, repairs & builds
            </a>
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="eyebrow uppercase">{column.title}</p>
              <ul className="mt-2 grid gap-1.5">
                {column.links.map(([href, label]) => (
                  <li key={href}>
                    {href.startsWith("http") ? (
                      <a href={href} className="text-[13px] text-foreground/80 hover:text-foreground" target="_blank" rel="noopener noreferrer">{label}</a>
                    ) : (
                      <Link href={href} className="text-[13px] text-foreground/80 hover:text-foreground">{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <nav aria-label="Legal links" className="mt-8 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        {LEGAL_LINKS.map(([href, label]) => <Link key={href} href={href} className="text-muted-foreground hover:text-foreground">{label}</Link>)}
      </nav>
      <p className="mt-3 max-w-4xl text-[11px] leading-relaxed text-muted-foreground">
        <Link href="/legal/disclaimer/" className="underline underline-offset-2">Not investment advice.</Link> Quotes and the options tape are delayed about 15 minutes; filings are delayed by their sources. Dealer gamma uses the naive open-interest sign (calls dealer-long, puts dealer-short) and is an estimate. Scores and ratings are rule-based descriptions of current data, not forecasts.
      </p>
    </footer>
  );
}

export function ModuleFrame({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-16 md:pb-0">
      <SiteNav />
      <main className="mx-auto flex w-full max-w-[1440px] min-w-0 flex-col gap-5 px-4 py-6 md:px-6 md:py-8">
        <header className="pb-1">
          <h1 className="text-[26px] leading-tight font-bold tracking-[-0.025em] md:text-[34px]">{title}</h1>
          <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-muted-foreground md:text-[15px]">{lede}</p>
        </header>
        {children}
        <SiteFooter />
      </main>
    </div>
  );
}
