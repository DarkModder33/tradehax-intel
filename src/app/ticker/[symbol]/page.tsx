import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertsStrip } from "@/components/alerts/feed";
import { RatingBadge, Takeaways } from "@/components/intel/rating";
import { etStamp } from "@/components/intel/trust-strip";
import { ModuleFrame } from "@/components/module-frame";
import { NewsList } from "@/components/news/list";
import { GexBoard } from "@/components/options/gex-board";
import { LiveChange, LiveQuoteHeadline } from "@/components/ticker/live-quote";
import { PriceChart } from "@/components/ticker/price-chart";
import { WatchToggle } from "@/components/ticker/watch-toggle";
import { TICKER_PAGES, tickerDescription, tickerProfile } from "@/lib/ticker/profile";
import { cn } from "@/lib/utils";

export const dynamicParams = false;

export function generateStaticParams() {
  return TICKER_PAGES.map((symbol) => ({ symbol }));
}

export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }): Promise<Metadata> {
  const { symbol } = await params;
  const profile = tickerProfile(symbol);
  const name = profile.info?.name ?? symbol;
  const title = `${symbol} options flow, gamma levels, dark pool and insider trades: ${name}`;
  const description = tickerDescription(profile);
  return {
    title,
    description,
    alternates: { canonical: `/ticker/${symbol}/` },
    openGraph: { title: `${symbol} on TradeHax AI`, description, url: `https://tradehaxai.tech/ticker/${symbol}/`, type: "website" },
    twitter: { card: "summary_large_image", title: `${symbol} on TradeHax AI`, description },
  };
}

const usd = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(0)}K`;
  return `$${value.toFixed(2)}`;
};
const pct = (value: number | null | undefined, digits = 1) => (value == null ? "n/a" : `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`);
const FORM4: Record<string, string> = { P: "Open-market buy", S: "Open-market sale", A: "Award", M: "Option exercise", F: "Tax withholding", G: "Gift", C: "Conversion", D: "Disposition to issuer" };

function Stat({ label, value, tone }: { label: string; value: string; tone?: "bull" | "bear" | null }) {
  return (
    <div className="rounded-lg bg-white/[0.03] px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn("font-mono text-[15px] font-semibold tabular-nums", tone === "bull" && "text-bullish", tone === "bear" && "text-bearish")}>{value}</p>
    </div>
  );
}

function Card({ title, children, note, id }: { title: string; children: React.ReactNode; note?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="surface scroll-mt-20 p-3 md:p-4">
      <h2 className="section-title mb-3">{title}</h2>
      {children}
      {note ? <p className="mt-2 text-[11px] text-muted-foreground">{note}</p> : null}
    </section>
  );
}

export default async function Page({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  if (!TICKER_PAGES.includes(symbol)) notFound();
  const p = tickerProfile(symbol);
  const t = p.technicals;
  const lastFull = [...p.options].reverse().find((day) => day.netGex != null) ?? null;
  // The data-run price: the same spot the rating, commentary and technicals use. The headline
  // replaces it with a live quote (pre-market, regular, after-hours) once the browser loads it.
  const price = p.info?.price ?? p.info?.quotePrice ?? null;
  const runStamp = etStamp(p.asOf);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${symbol} market intelligence`,
    url: `https://tradehaxai.tech/ticker/${symbol}/`,
    about: { "@type": "Corporation", name: p.info?.name ?? symbol, tickerSymbol: symbol },
    publisher: { "@type": "Organization", name: "TradeHax AI", url: "https://tradehaxai.tech" },
    dateModified: p.asOf ?? undefined,
  };
  return (
    <ModuleFrame title={`${symbol} · ${p.info?.name ?? symbol}`} lede={`${p.info?.sector ?? "Covered ticker"}${p.info?.industry ? ` · ${p.info.industry}` : ""}${p.info?.mcap ? ` · ${usd(p.info.mcap)} market cap` : ""}. Data as of ${etStamp(p.asOf)}.`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <LiveQuoteHeadline symbol={symbol} fallback={{ price, lastSessionPct: p.info?.change ?? null, asOf: runStamp }} />
        {p.rating ? <RatingBadge rating={p.rating} size="lg" /> : <span className="pill">Not rated: fewer than 3 factors have data</span>}
        <WatchToggle symbol={symbol} />
        <Link href={`/terminal/?q=${encodeURIComponent(`What is going on with ${symbol}?`)}`} className="btn-ghost h-9 px-3 text-[13px]">Ask AI about {symbol}</Link>
      </div>
      <nav aria-label="On this page" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 text-[12px] [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
        {[["#rating", "Rating"], ["#flow", "Flow"], ["#gamma", "Gamma"], ["#darkpool", "Dark pool"], ["#insiders", "Insiders & Congress"], ["#earnings", "Earnings"], ["#news", "News"], ["#similar", "Similar"]].map(([href, label]) => (
          <a key={href} href={href} className="chip h-8 shrink-0">{label}</a>
        ))}
      </nav>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <PriceChart symbol={symbol} />
        <div id="rating" className="scroll-mt-20">
          {p.rating ? <Takeaways rating={p.rating} title={`AI Takeaways: ${symbol}`} context={`Six-factor rating from the ${runStamp} data run; prices in the reasons are from that run. Rules-based, not a forecast.`} /> : (
            <div className="surface p-4 text-[13px] text-muted-foreground">Not enough factors had data to rate {symbol} this run. <Link className="underline" href="/about/methodology/#rating">How ratings work</Link></div>
          )}
        </div>
      </div>

      {p.commentary.length ? (
        <Card title="Desk commentary" note="Generated by fixed templates from the numbers on this page. No human edits, no predictions.">
          <div className="grid gap-2 text-[14px] leading-relaxed text-foreground/90">{p.commentary.map((line) => <p key={line.slice(0, 40)}>{line}</p>)}</div>
        </Card>
      ) : null}

      <Card title="Technicals and volatility" note="Daily technicals from Alpaca bars; IV30 from the delayed Cboe chain; short interest from FINRA (twice monthly).">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="RSI (14)" value={t?.rsi14 != null ? t.rsi14.toFixed(0) : "n/a"} />
          <Stat label="vs 50-day avg" value={t?.sma50 && price ? pct((price / t.sma50 - 1) * 100) : "n/a"} tone={t?.sma50 && price ? (price >= t.sma50 ? "bull" : "bear") : null} />
          <Stat label="vs 200-day avg" value={t?.sma200 && price ? pct((price / t.sma200 - 1) * 100) : "n/a"} tone={t?.sma200 && price ? (price >= t.sma200 ? "bull" : "bear") : null} />
          <Stat label="1 month" value={pct(t?.ret1m != null ? t.ret1m * 100 : null)} tone={t?.ret1m == null ? null : t.ret1m >= 0 ? "bull" : "bear"} />
          <Stat label="3 months" value={pct(t?.ret3m != null ? t.ret3m * 100 : null)} tone={t?.ret3m == null ? null : t.ret3m >= 0 ? "bull" : "bear"} />
          <Stat label="From 52w high" value={pct(t?.pctFrom52wHigh != null ? t.pctFrom52wHigh * 100 : null)} />
          <Stat label="ATR % of price" value={t?.atrPct != null ? `${(t.atrPct * 100).toFixed(1)}%` : "n/a"} />
          <Stat label="Rel. volume (20d)" value={t?.rvol20 != null ? `${t.rvol20.toFixed(2)}x` : "n/a"} />
          <Stat label="IV30" value={p.iv30 != null ? `${p.iv30.toFixed(1)}%` : "n/a"} />
          <Stat label="Short interest" value={p.short ? `${(p.short.shares / 1e6).toFixed(1)}M sh` : "n/a"} />
          <Stat label="Days to cover" value={p.short?.daysToCover != null ? p.short.daysToCover.toFixed(1) : "n/a"} />
          <Stat label="SI change" value={p.short?.changePct != null ? pct(p.short.changePct) : "n/a"} />
        </div>
      </Card>

      <div id="flow" className="scroll-mt-20">
        <AlertsStrip ticker={symbol} limit={8} sort="score" title={`${symbol} smart money alerts`} />
      </div>

      {p.options.length ? (
        <Card title="Options activity by session" note="Full-chain sessions only show net gamma. Premium is volume × last price from the delayed Cboe chain.">
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead className="text-muted-foreground"><tr><th className="py-1 text-left font-medium">Session</th><th className="py-1 text-right font-medium">Call premium</th><th className="py-1 text-right font-medium">Put premium</th><th className="py-1 text-right font-medium">Call share</th><th className="py-1 text-right font-medium">Net gamma / 1%</th><th className="py-1 text-right font-medium">Flip</th></tr></thead>
              <tbody className="font-mono tabular-nums">
                {[...p.options].reverse().slice(0, 8).map((day) => {
                  const share = day.callPremium && day.putPremium ? day.callPremium / (day.callPremium + day.putPremium) : null;
                  return (
                    <tr key={day.date} className="border-t border-white/[0.05]">
                      <td className="py-1">{day.date}</td>
                      <td className="py-1 text-right">{day.callPremium ? usd(day.callPremium) : "n/a"}</td>
                      <td className="py-1 text-right">{day.putPremium ? usd(day.putPremium) : "n/a"}</td>
                      <td className={cn("py-1 text-right", share != null && (share >= 0.5 ? "text-bullish" : "text-bearish"))}>{share != null ? `${(share * 100).toFixed(0)}%` : "n/a"}</td>
                      <td className={cn("py-1 text-right", day.netGex != null && (day.netGex >= 0 ? "text-bullish" : "text-bearish"))}>{day.netGex != null ? usd(day.netGex) : "partial"}</td>
                      <td className="py-1 text-right">{day.flip ? day.flip.toFixed(2) : "n/a"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <section id="gamma" className="scroll-mt-20">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="section-title">Gamma levels (live, delayed chain)</h2>
          <Link href={`/gex/?s=${symbol}`} className="text-[12px] text-gold hover:underline">Full gamma map →</Link>
        </div>
        {lastFull?.flip ? <p className="mb-2 text-[12px] text-muted-foreground">Last stored full session ({lastFull.date}): flip {lastFull.flip.toFixed(2)}, regime {lastFull.regime ?? "n/a"}.</p> : null}
        <GexBoard initial={symbol} compact />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card id="darkpool" title="Dark pool (off-exchange) volume" note="FINRA ATS weekly summary, published with a 2 to 4 week lag. Live off-exchange prints appear in the alerts above as 'Off-exchange prints'.">
          {p.ats ? (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <Stat label={`Week of ${p.ats.weekStart}`} value={usd(p.ats.notional)} />
                <Stat label="Shares" value={`${(p.ats.shares / 1e6).toFixed(2)}M`} />
              </div>
              <ul className="grid gap-1 text-[12px]">
                {p.ats.venues.map((venue) => (
                  <li key={venue.name} className="flex justify-between gap-2"><span className="truncate">{venue.name}</span><span className="font-mono">{usd(venue.notional)}</span></li>
                ))}
              </ul>
            </>
          ) : <p className="text-[13px] text-muted-foreground">{symbol} was not in the latest FINRA ATS top list we store.</p>}
        </Card>

        <Card id="insiders" title="Insider and Congress trades" note={<>SEC Form 4 filings and House periodic transaction reports. <Link className="underline" href="/insiders/">All insiders</Link> · <Link className="underline" href="/congress/">All Congress trades</Link></>}>
          {p.insiders.length ? (
            <ul className="mb-3 grid gap-1.5 text-[12px]">
              {p.insiders.map((row) => (
                <li key={`${row.filed}${row.owner}${row.shares}`} className="flex flex-wrap justify-between gap-x-3">
                  <span><span className="font-mono text-muted-foreground">{row.filed}</span> {row.owner}</span>
                  <span className={row.code === "P" ? "text-bullish" : row.code === "S" ? "text-bearish" : "text-muted-foreground"}>{FORM4[row.code] ?? row.code} · {row.shares.toLocaleString("en-US")} sh{row.price ? ` @ $${row.price.toFixed(2)}` : ""}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mb-3 text-[13px] text-muted-foreground">No Form 4 filings for {symbol} in the stored window.</p>}
          {p.congress.length ? (
            <ul className="grid gap-1.5 text-[12px]">
              {p.congress.map((row) => (
                <li key={`${row.date}${row.member}${row.type}${row.amount}`} className="flex flex-wrap justify-between gap-x-3">
                  <span><span className="font-mono text-muted-foreground">{row.date}</span> {row.member} ({row.party.charAt(0)})</span>
                  <span className={/purchase/i.test(row.type) ? "text-bullish" : /sale/i.test(row.type) ? "text-bearish" : ""}>{row.type} · {row.amount}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-muted-foreground">No House trades disclosed for {symbol} in the stored window.</p>}
        </Card>
      </div>

      <Card id="earnings" title="Earnings: implied vs actual moves" note="Implied move is the at-the-money straddle before the report; actual is the close-to-close reaction.">
        {p.earnings.next ? (
          <p className="mb-3 text-[14px]">Next report <b>{p.earnings.next.date}</b>{p.earnings.next.implied != null ? <>: options price a <b>±{(p.earnings.next.implied * 100).toFixed(1)}%</b> move</> : null}{p.earnings.next.avgMove != null ? <>, versus an average actual move of {(p.earnings.next.avgMove * 100).toFixed(1)}%</> : null}.</p>
        ) : null}
        {p.earnings.history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead className="text-muted-foreground"><tr><th className="py-1 text-left font-medium">Report</th><th className="py-1 text-right font-medium">Implied</th><th className="py-1 text-right font-medium">Actual</th><th className="py-1 text-right font-medium">EPS surprise</th></tr></thead>
              <tbody className="font-mono tabular-nums">
                {p.earnings.history.map((row) => (
                  <tr key={row.date} className="border-t border-white/[0.05]">
                    <td className="py-1">{row.date}</td>
                    <td className="py-1 text-right">{row.implied != null ? `±${(row.implied * 100).toFixed(1)}%` : "n/a"}</td>
                    <td className={cn("py-1 text-right", row.realized != null && (row.realized >= 0 ? "text-bullish" : "text-bearish"))}>{row.realized != null ? pct(row.realized * 100) : "n/a"}</td>
                    <td className="py-1 text-right">{row.surprise != null ? pct(row.surprise) : "n/a"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !p.earnings.next ? <p className="text-[13px] text-muted-foreground">No stored earnings reactions for {symbol}{/^(SPY|QQQ|IWM|DIA|XL|GLD|TLT|HYG|SMH)/.test(symbol) ? " (it is a fund)" : ""}.</p> : null}
      </Card>

      <section id="news" className="scroll-mt-20">
        <h2 className="section-title mb-2">{symbol} news from the desk</h2>
        <NewsList stories={p.news} empty={`No desk stories on ${symbol} yet. Stories publish only when a move clears the materiality bar.`} compact />
      </section>

      {p.similar.length ? (
        <Card id="similar" title={`Similar to ${symbol}: ${p.info?.sector ?? ""}`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {p.similar.map((row) => (
              <Link key={row.symbol} href={`/ticker/${row.symbol}/`} className="rounded-lg bg-white/[0.03] px-3 py-2 hover:bg-white/[0.06]">
                <p className="flex items-baseline justify-between gap-2 font-mono text-[13px] font-semibold">{row.symbol}<LiveChange symbol={row.symbol} fallback={row.change} className="text-[11px]" /></p>
                <p className="truncate text-[11px] text-muted-foreground">{row.name}</p>
                <p className="mt-1 text-[11px]">{row.rating != null ? `${row.rating.toFixed(1)}/10 · ${row.label}` : "Not rated"}</p>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}
      <p className="text-[11px] text-muted-foreground">Analyst rating changes are not shown: there is no free, licensable source for them. Not investment advice. <Link className="underline" href="/about/methodology/">Methodology</Link></p>
    </ModuleFrame>
  );
}
