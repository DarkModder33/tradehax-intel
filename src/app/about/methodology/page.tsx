import type { Metadata } from "next";
import Link from "next/link";
import { ModuleFrame } from "@/components/module-frame";
import { etStamp } from "@/components/intel/trust-strip";
import { SMART_MONEY_RULES } from "@/lib/alerts/smart-money";
import { SCORE_WEIGHTS } from "@/lib/flow/score";
import { readData } from "@/lib/intel/build-data";
import { RATING_WEIGHTS } from "@/lib/intel/rating";
import { snapshot } from "@/lib/intel/snapshot";

export const metadata: Metadata = {
  title: "Methodology: data sources, scores and formulas",
  description: "Every TradeHax AI score, its formula and the free public data behind it: Smart Money Score, six-factor rating, Market Pulse, gamma and the news desk.",
};

const SOURCES = [
  ["Options chains, IV, open interest", "Cboe delayed quotes (about 15 min)", "Every data run (about every 30 min on weekdays) and live on gamma pages"],
  ["Option prints (sweeps, blocks)", "Alpaca options trades via the TradeHax worker (indicative feed)", "Live tape, 30-second refresh; stored each run"],
  ["Stock prices and bars", "Alpaca SIP (about 15 min delayed); Nasdaq screener for breadth", "Each run; charts live"],
  ["Off-exchange (dark pool) prints", "Alpaca SIP trades with off-exchange condition codes via the worker", "Live; stored each run"],
  ["Dark pool weekly volume", "FINRA ATS transparency data", "Weekly, 2 to 4 week lag"],
  ["Short interest", "FINRA equity short interest", "Twice a month"],
  ["Insider trades", "SEC EDGAR Form 4", "Each run"],
  ["Congress trades", "House Clerk periodic transaction reports (Senate feed currently unavailable)", "Daily"],
  ["Earnings dates and reactions", "Nasdaq earnings calendar; implied move from Alpaca option bars (ATM straddle)", "Daily"],
  ["Economic calendar", "Nasdaq economic events", "Daily"],
] as const;

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="scroll-mt-20 text-[19px] font-bold md:text-[21px]">{children}</h2>;
}

export default function Page() {
  const history = readData<{ since?: string }>("intel-history.json");
  const firstLogged = history?.since ?? null;
  const { pulse, generatedAt } = snapshot();
  return (
    <ModuleFrame title="Methodology" lede="What every number on TradeHax AI means, where it comes from and how it is computed. Scores describe the data; none is a forecast or a probability of profit.">
      <nav aria-label="Sections" className="flex flex-wrap gap-1.5 text-[12px]">
        {[["#sources", "Data sources"], ["#smart-money", "Smart Money Score"], ["#rating", "Ticker rating"], ["#pulse", "Market Pulse"], ["#gamma", "Gamma"], ["#news", "News desk"], ["#track-record", "Track record"], ["#ai", "AI analyst"], ["#unusual", "Unusual score"]].map(([href, label]) => (
          <a key={href} href={href} className="chip h-8">{label}</a>
        ))}
      </nav>
      <div className="grid max-w-3xl gap-8 text-[14px] leading-relaxed text-foreground/90">
        <section className="grid gap-3">
          <H id="sources">Data sources</H>
          <p>Everything is free, public or delayed data. Latest data run: {etStamp(generatedAt)}.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead className="text-muted-foreground"><tr><th className="py-1 pr-3 text-left font-medium">Data</th><th className="py-1 pr-3 text-left font-medium">Source</th><th className="py-1 text-left font-medium">Refresh</th></tr></thead>
              <tbody>{SOURCES.map(([what, source, refresh]) => <tr key={what} className="border-t border-white/[0.06] align-top"><td className="py-1.5 pr-3 font-medium">{what}</td><td className="py-1.5 pr-3">{source}</td><td className="py-1.5 text-muted-foreground">{refresh}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-3">
          <H id="smart-money">Smart Money Score (0-100)</H>
          <p>Scored for every sweep and block. Points are added for each rule the print meets; the alert card shows the checklist. Direction comes from the side: calls bought at the ask or puts sold at the bid read bullish, and the reverse reads bearish.</p>
          <ul className="grid gap-1.5">{SMART_MONEY_RULES.map((rule) => <li key={rule.key}><b>{rule.label}</b> · up to {rule.points} points. {rule.rule}</li>)}</ul>
          <p className="text-muted-foreground">Total possible: {SMART_MONEY_RULES.reduce((sum, rule) => sum + rule.points, 0)}. Off-exchange stock prints have no buy or sell side in public data, so they are listed but not scored.</p>
        </section>

        <section className="grid gap-3">
          <H id="rating">Ticker rating (1-10)</H>
          <p>Each factor is scaled to −1 (bearish) … +1 (bullish). The rating is 5 + 5 × the weighted mean of the factors that have data. A ticker needs at least three factors to be rated. Labels: Bullish ≥ 6.5, Leaning bullish ≥ 5.5, Neutral above 4.5, Leaning bearish above 3.5, otherwise Bearish.</p>
          <ul className="grid gap-1.5">
            <li><b>Trend ({RATING_WEIGHTS.trend * 100}%)</b>: +1 for price above each of the 50- and 200-day averages, −1 for below, averaged.</li>
            <li><b>Momentum ({RATING_WEIGHTS.momentum * 100}%)</b>: one-month return ÷ 10% and (RSI − 50) ÷ 25, each clipped to ±1, averaged.</li>
            <li><b>Options premium ({RATING_WEIGHTS.options * 100}%)</b>: (call share of premium − 50%) × 4 in the last full-chain session.</li>
            <li><b>Dealer gamma ({RATING_WEIGHTS.gamma * 100}%)</b>: distance of spot from the gamma flip ÷ 2%.</li>
            <li><b>Large prints ({RATING_WEIGHTS.flow * 100}%)</b>: (bullish − bearish sweep and block premium) ÷ total, over 7 days, once $1M or more has printed.</li>
            <li><b>Insider and Congress ({RATING_WEIGHTS.filings * 100}%)</b>: (purchases − sales) ÷ total over recent Form 4 (30 days) and House (60 days) filings, once there are two or more.</li>
          </ul>
          <p>The AI Takeaways box on each article and ticker page lists the factors above +0.1 as bullish and below −0.1 as bearish, with the exact numbers behind each.</p>
        </section>

        <section className="grid gap-3">
          <H id="pulse">Market Pulse (0-100)</H>
          <p>The average of the components that have data (at least two). Today: {pulse.score ?? "n/a"} ({pulse.label}).</p>
          <ul className="grid gap-1.5">{pulse.components.map((component) => <li key={component.key}><b>{component.label}</b>: {component.formula || "Not scored."} <span className="text-muted-foreground">Source: {component.source}.</span></li>)}</ul>
          <p>Labels: Strongly bullish ≥ 80, Moderately bullish ≥ 60, Neutral above 40, Moderately bearish above 20, otherwise Strongly bearish. The VIX itself is not licensed for free redistribution, so SPY 30-day implied volatility (which the VIX closely tracks) stands in.</p>
        </section>

        <section className="grid gap-3">
          <H id="gamma">Gamma exposure</H>
          <p>Per contract: gamma × open interest × 100 × spot² × 1%, giving dollar delta change per 1% move. The usual convention assumes dealers are long the calls and short the puts customers trade, so net gamma = call gamma − put gamma. Real dealer positioning is not public, so treat levels as estimates.</p>
          <ul className="grid gap-1.5">
            <li><b>Call wall</b>: strike above spot with the most call gamma. <b>Put wall</b>: strike below spot with the most put gamma.</li>
            <li><b>Gamma flip</b>: the price where net gamma, repriced across a grid of 85% to 115% of spot, changes sign.</li>
            <li><b>Hedging simulator</b>: dealer hedge flow from spot S₀ to S₁ = −∫ G(s) ÷ (0.01·s) ds over the repriced profile, holding open interest and implied volatility fixed.</li>
          </ul>
        </section>

        <section className="grid gap-3">
          <H id="news">News desk</H>
          <p>Stories are written by fixed templates from stored data when a number clears a materiality threshold. Each names its sources and timestamps; an empty or partial dataset never becomes a story. Flow-spike stories compare only full-chain sessions, after partial captures produced false spikes on Nov 30, 2026 (those stories were retracted). Story graphics and share images are drawn from the story&apos;s own numbers at build time.</p>
        </section>

        <section className="grid gap-3">
          <H id="track-record">Track record</H>
          <p>Every data run logs the Market Pulse, each rating and each spot price to <code>intel-history.json</code>{firstLogged ? `, starting ${firstLogged}` : ""}. A rating counts as a call when it is 6.5 or higher (bullish) or 3.5 or lower (bearish); it resolves after 5 trading days. Accuracy is shown only after 30 calls resolve. Until then the site says &ldquo;tracking since&rdquo; and shows no hit rate.</p>
        </section>

        <section className="grid gap-3">
          <H id="ai">AI analyst</H>
          <p>The <Link className="underline" href="/terminal/">AI Terminal</Link> answers from the same published JSON files this site is built from, on Cloudflare Workers AI (free tier). It is told to cite numbers from that data and to say when it does not know. It is rate-limited; when the free quota runs out, the terminal falls back to rules-based answers from the data on the page.</p>
        </section>

        <section className="grid gap-3">
          <H id="unusual">Unusual-activity score (flow pages)</H>
          <p>A weighted mix of clipped factors on the flow pages. It is not a probability of profit.</p>
          <ul>{Object.entries(SCORE_WEIGHTS).map(([name, weight]) => <li key={name}>{name}: {Math.round(weight * 100)}%</li>)}</ul>
          <p className="text-muted-foreground">Until a ticker has 20 stored prints, the median premium is thin and the score is marked building.</p>
        </section>
      </div>
    </ModuleFrame>
  );
}
