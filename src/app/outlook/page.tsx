import type { Metadata } from "next";
import Link from "next/link";
import { PulseCard } from "@/components/intel/pulse-card";
import { etStamp } from "@/components/intel/trust-strip";
import { ModuleFrame } from "@/components/module-frame";
import { NewsList } from "@/components/news/list";
import { feedContext, smartMoneyScore } from "@/lib/alerts/smart-money";
import { readData } from "@/lib/intel/build-data";
import { latestFull } from "@/lib/intel/pulse";
import { snapshot } from "@/lib/intel/snapshot";
import { loadNews } from "@/lib/news/load";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Daily market outlook: pulse, key gamma levels, earnings and smart money",
  description: "A free daily outlook rebuilt from market data every run: Market Pulse, SPY and QQQ gamma levels, sector leadership, earnings and the top-scored flow.",
};

interface CalendarRow { kind: string; date: string; gmt?: string; country?: string; eventName?: string; consensus?: string; previous?: string; symbol?: string; name?: string; time?: string }

const pct = (value: number | null | undefined) => (value == null ? "n/a" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`);
const clean = (text: string | undefined) => (text ?? "").replace(/&nbsp;/g, "").trim();

export default function Page() {
  const snap = snapshot();
  const { bundle, pulse, ratings, info } = snap;
  const levels = ["SPY", "QQQ", "IWM"].map((symbol) => {
    const day = latestFull(bundle.options?.series?.[symbol]);
    const tech = bundle.technicals?.rows?.[symbol];
    const spot = info[symbol]?.quotePrice ?? day?.spot ?? null;
    return { symbol, day, tech, spot };
  });
  const sectors = Object.entries(bundle.technicals?.rows ?? {})
    .filter(([symbol]) => /^XL[A-Z]{1,2}$/.test(symbol) || symbol === "SMH")
    .map(([symbol, row]) => ({ symbol, ret5d: row.ret5d != null ? row.ret5d * 100 : null, ret1m: row.ret1m != null ? row.ret1m * 100 : null, name: info[symbol]?.name ?? symbol }))
    .filter((row) => row.ret5d != null)
    .sort((a, b) => (b.ret5d ?? 0) - (a.ret5d ?? 0));
  const alerts = bundle.alerts?.alerts ?? [];
  const refMs = snap.generatedAt ? Date.parse(snap.generatedAt) : alerts.reduce((max, alert) => Math.max(max, Date.parse(alert.at) || 0), 0);
  const refDate = new Date(refMs);
  const context = feedContext(alerts);
  const cutoff = refMs - 36 * 3600_000;
  const topFlow = alerts
    .filter((alert) => Date.parse(alert.at) >= cutoff || Date.parse(alert.seenAt ?? "") >= cutoff)
    .map((alert) => ({ alert, score: smartMoneyScore(alert, context) }))
    .filter((row): row is { alert: (typeof alerts)[number]; score: NonNullable<ReturnType<typeof smartMoneyScore>> } => row.score != null)
    .sort((a, b) => b.score.score - a.score.score)
    .slice(0, 6);
  const calendar = readData<{ rows: CalendarRow[] }>("calendar.json")?.rows ?? [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(refDate);
  const macro = calendar.filter((row) => row.kind === "economic" && row.country === "United States" && row.date >= today).slice(0, 8);
  const upcoming = (bundle.earnings?.upcoming ?? []).slice(0, 8);
  const ranked = Object.entries(ratings).filter(([, rating]) => rating.rating != null).sort((a, b) => (b[1].rating ?? 0) - (a[1].rating ?? 0));
  const stories = loadNews().stories.filter((story) => story.format === "desk").slice(0, 4);

  const spy = levels[0];
  const headline = [
    `Market Pulse ${pulse.score ?? "n/a"}/100, ${pulse.label.toLowerCase()}.`,
    spy.day?.flip && spy.spot ? `SPY ${spy.spot >= spy.day.flip ? "holds above" : "trades below"} its gamma flip near ${spy.day.flip.toFixed(0)}, so dealer hedging ${spy.spot >= spy.day.flip ? "should damp" : "may amplify"} moves.` : "",
    sectors[0] ? `${sectors[0].symbol} leads sectors over five sessions (${pct(sectors[0].ret5d)}); ${sectors.at(-1)?.symbol} lags (${pct(sectors.at(-1)?.ret5d)}).` : "",
  ].filter(Boolean).join(" ");

  return (
    <ModuleFrame title={`Daily outlook · ${new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" }).format(refDate)}`} lede={`Rebuilt automatically from the data run at ${etStamp(snap.generatedAt)}. Every line below is computed; nothing is hand-written or predicted.`}>
      <p className="surface accent-top px-4 py-3 text-[15px] leading-relaxed md:text-[16px]">{headline}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <PulseCard pulse={pulse} />
        <section className="surface p-3 md:p-4">
          <h2 className="section-title mb-3">Key index levels</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {levels.map(({ symbol, day, tech, spot }) => (
              <Link key={symbol} href={`/ticker/${symbol}/`} className="rounded-lg bg-white/[0.03] p-3 hover:bg-white/[0.06]">
                <p className="flex items-baseline justify-between font-mono text-[14px] font-semibold">{symbol}<span>{spot?.toFixed(2) ?? "n/a"}</span></p>
                <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[12px]">
                  <dt className="text-muted-foreground">Gamma flip</dt><dd className="text-right font-mono">{day?.flip?.toFixed(2) ?? "n/a"}</dd>
                  <dt className="text-muted-foreground">Regime</dt><dd className={cn("text-right", day?.netGex != null && (day.netGex >= 0 ? "text-bullish" : "text-bearish"))}>{day?.netGex == null ? "n/a" : day.netGex >= 0 ? "Long gamma" : "Short gamma"}</dd>
                  <dt className="text-muted-foreground">50-day</dt><dd className="text-right font-mono">{tech?.sma50?.toFixed(2) ?? "n/a"}</dd>
                  <dt className="text-muted-foreground">200-day</dt><dd className="text-right font-mono">{tech?.sma200?.toFixed(2) ?? "n/a"}</dd>
                  <dt className="text-muted-foreground">RSI 14</dt><dd className="text-right font-mono">{tech?.rsi14?.toFixed(0) ?? "n/a"}</dd>
                </dl>
              </Link>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Flip from the last full-chain session ({spy.day?.date ?? "n/a"}). <Link className="underline" href="/gex/">Live gamma map</Link></p>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="surface p-3 md:p-4">
          <h2 className="section-title mb-3">Sector leadership, five sessions</h2>
          <ul className="grid gap-1.5">
            {sectors.map((row) => {
              const width = Math.min(100, (Math.abs(row.ret5d ?? 0) / Math.max(...sectors.map((item) => Math.abs(item.ret5d ?? 0)), 0.1)) * 100);
              return (
                <li key={row.symbol} className="grid grid-cols-[3.5rem_1fr_4rem] items-center gap-2 text-[12px]">
                  <Link href={`/ticker/${row.symbol}/`} className="font-mono font-semibold hover:underline">{row.symbol}</Link>
                  <div className="h-2 rounded-full bg-white/[0.05]"><div className={cn("h-2 rounded-full", (row.ret5d ?? 0) >= 0 ? "bg-bullish" : "bg-bearish")} style={{ width: `${width}%` }} /></div>
                  <span className="text-right font-mono">{pct(row.ret5d)}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="surface p-3 md:p-4">
          <h2 className="section-title mb-3">Top-scored flow, last 36 hours</h2>
          {topFlow.length ? (
            <ul className="grid gap-2">
              {topFlow.map(({ alert, score }) => (
                <li key={alert.id} className="flex items-start gap-2 text-[13px]">
                  <span className={cn("pill shrink-0 font-mono", score.direction === "Bullish" ? "pill-bull" : score.direction === "Bearish" ? "pill-bear" : "")}>{score.score}</span>
                  <Link href={`/ticker/${alert.ticker}/`} className="hover:underline">{score.summary}</Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-muted-foreground">No sweeps or blocks were stored in the last 36 hours.</p>}
          <Link href="/alerts/?sort=score" className="mt-3 inline-block text-[12px] text-gold hover:underline">All alerts by score →</Link>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="surface p-3 md:p-4">
          <h2 className="section-title mb-3">Highest and lowest rated</h2>
          <ul className="grid gap-1 text-[13px]">
            {[...ranked.slice(0, 4), ...ranked.slice(-4)].map(([symbol, rating], index) => (
              <li key={symbol} className={cn("flex justify-between", index === 4 && "mt-2 border-t border-white/[0.06] pt-2")}>
                <Link href={`/ticker/${symbol}/`} className="font-mono hover:underline">{symbol}</Link>
                <span className={/bullish/i.test(rating.label) ? "text-bullish" : /bearish/i.test(rating.label) ? "text-bearish" : "text-gold"}>{rating.rating?.toFixed(1)} · {rating.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="surface p-3 md:p-4">
          <h2 className="section-title mb-3">Earnings ahead</h2>
          {upcoming.length ? (
            <ul className="grid gap-1 text-[13px]">
              {upcoming.map((row) => (
                <li key={`${row.sym}${row.reportDate}`} className="flex justify-between gap-2"><span><span className="font-mono">{row.sym}</span> <span className="text-muted-foreground">{row.reportDate}</span></span><span className="font-mono">{row.implied != null ? `±${(row.implied * 100).toFixed(1)}%` : "n/a"}</span></li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-muted-foreground">No covered names report in the next window.</p>}
          <p className="mt-2 text-[11px] text-muted-foreground">Options-implied move from the at-the-money straddle.</p>
        </section>
        <section className="surface p-3 md:p-4">
          <h2 className="section-title mb-3">US economic calendar</h2>
          {macro.length ? (
            <ul className="grid gap-1 text-[13px]">
              {macro.map((row) => (
                <li key={`${row.date}${row.eventName}`} className="flex justify-between gap-2"><span className="truncate">{clean(row.eventName)}</span><span className="shrink-0 font-mono text-[11px] text-muted-foreground">{row.date.slice(5)}{row.gmt ? ` ${row.gmt} GMT` : ""}</span></li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-muted-foreground">No US releases listed for today in the stored calendar.</p>}
          <Link href="/calendar/" className="mt-2 inline-block text-[12px] text-gold hover:underline">Full calendar →</Link>
        </section>
      </div>
      {stories.length ? (
        <section>
          <h2 className="section-title mb-2">From the desk</h2>
          <NewsList stories={stories} empty="" compact />
        </section>
      ) : null}
    </ModuleFrame>
  );
}
