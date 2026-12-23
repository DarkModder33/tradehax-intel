import Link from "next/link";
import { PRICE, TRIAL_DAYS } from "@/lib/account/plans";
import { ArrowRight, Activity, Crosshair, EyeOff, Landmark, Sparkles } from "lucide-react";
import { AlertsStrip } from "@/components/alerts/feed";
import { GammaModule, NetPremiumModule } from "@/components/home/modules";
import { MarketStrip } from "@/components/home/market-strip";
import { MyDesk, WatchCard, type BoardRow } from "@/components/home/my-desk";
import { PulseCard } from "@/components/intel/pulse-card";
import { TrustStrip, etStamp } from "@/components/intel/trust-strip";
import type { Pulse } from "@/lib/intel/pulse";
import type { TrackRecord } from "@/lib/intel/track";
import { newsTypeLabel } from "@/lib/news/labels";
import { storyHref, type Story } from "@/lib/news/load";

const VALUE = [
  { icon: Activity, title: "Track where smart money is positioning", body: "Every large sweep and block scored 0-100, with the reasons spelled out.", href: "/alerts/", cta: "Smart money alerts" },
  { icon: Crosshair, title: "See where market makers may be forced to hedge", body: "Gamma walls, the flip level and a price simulator for dealer hedging.", href: "/gex/", cta: "Gamma levels" },
  { icon: EyeOff, title: "Spot the prints that never hit the lit tape", body: "Large off-exchange trades from the FINRA reporting facility.", href: "/offex/", cta: "Dark pool prints" },
  { icon: Landmark, title: "Follow insiders and Congress", body: "Form 4 buys and sells and House trade disclosures, parsed daily.", href: "/insiders/", cta: "Insider trades" },
  { icon: Sparkles, title: "Ask the AI Terminal", body: "\u201cWhy is SPY moving?\u201d \u201cShow bullish flow.\u201d Answers cite this site\u2019s data.", href: "/terminal/", cta: "Open the terminal" },
];

function stamp(iso: string) {
  return etStamp(iso);
}

export function HomeHero({ stories, pulse, board, track, generatedAt, datasets, leaders }: {
  stories: Story[];
  pulse: Pulse;
  board: Record<string, BoardRow>;
  track: TrackRecord;
  generatedAt: string | null;
  datasets: number;
  leaders: { bullish: BoardRow[]; bearish: BoardRow[] };
}) {
  const top = stories.slice(0, 4);
  const pulseLine = pulse.score != null ? `Market Pulse ${pulse.score}/100, ${pulse.label.toLowerCase()}. ${pulse.components.find((component) => component.key === "gamma")?.reading ?? ""}` : "Market Pulse is waiting for the next data run.";
  return (
    <main className="flex w-full flex-col">
      <section className="hero-glow hero-intro border-b border-white/[0.05]">
        <div className="mx-auto grid w-full max-w-[1440px] gap-8 px-4 pt-10 pb-10 md:px-6 md:pt-14 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-center">
          <div>
            <p className="pill pill-gold">Free to use · Last data run {etStamp(generatedAt)}</p>
            <h1 className="display mt-4">
              TradeHax <span className="text-gradient-gold">AI</span>
              <span className="mt-2 block text-[0.52em] leading-tight font-semibold tracking-[-0.02em] text-foreground/90">Institutional Market Intelligence For Retail Traders</span>
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted-foreground md:text-[17px]">
              See unusual options flow, dark-pool activity, gamma positioning, insider trades, and AI-powered market analysis before the crowd.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="#my-desk" className="btn-primary">Start Free <ArrowRight className="size-4" /></Link>
              <Link href="/alerts/" className="btn-ghost">View Smart Money Flow</Link>
            </div>
            <p className="mt-3 text-[12px] text-muted-foreground">Free needs no account or card. <Link href="/plans/" className="text-gold hover:underline">Pro: live tape, full gamma tools, unlimited AI, no ads. {TRIAL_DAYS}-day free trial · ${PRICE.month}/mo or ${PRICE.year}/yr.</Link> Delayed public data, clearly labeled. Not investment advice.</p>
            <p className="mt-2 text-[12px]">
              <a href="https://tradehax.net" className="text-gold hover:underline" target="_blank" rel="noopener noreferrer">
                Looking for repairs, builds or Web3 consulting? → tradehax.net
              </a>
            </p>
          </div>
          <PulseCard pulse={pulse} />
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-10 px-4 pt-8 md:px-6">
        <div className="my-desk">
          <MyDesk board={board} pulseLine={pulseLine} />
        </div>

        <section aria-label="Market strip" className="grid gap-2">
          <MarketStrip />
        </section>

        <section aria-labelledby="what" className="grid gap-3">
          <h2 id="what" className="section-title">What TradeHax AI shows you</h2>
          <div className="swipe-row" style={{ ["--cols" as string]: 5 }}>
            {VALUE.map((item) => (
              <Link key={item.href} href={item.href} className="surface group flex flex-col p-4 transition-colors hover:border-white/15">
                <item.icon className="size-5 text-gold" />
                <h3 className="mt-3 text-[14px] leading-snug font-semibold">{item.title}</h3>
                <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{item.body}</p>
                <span className="mt-auto pt-3 text-[12px] text-gold group-hover:underline">{item.cta} →</span>
              </Link>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <AlertsStrip limit={10} title="Highest-scoring prints, last 36 hours" sort="score" />
          <section aria-labelledby="top-stories">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 id="top-stories" className="section-title">Top stories</h2>
              <Link href="/news/" className="text-xs text-muted-foreground hover:text-foreground">News →</Link>
            </div>
            {top.length === 0 ? (
              <div className="surface px-4 py-3 text-xs text-muted-foreground">No story cleared the bar in the latest run.</div>
            ) : (
              <ul className="surface divide-y divide-white/[0.05]">
                {top.map((story) => (
                  <li key={story.id}>
                    <Link href={storyHref(story)} className="group block px-4 py-3">
                      <span className="text-[11px] text-muted-foreground">{newsTypeLabel(story.type)} · {stamp(story.publishedAt)}</span>
                      <span className="mt-0.5 block text-[14px] leading-snug font-medium group-hover:text-gold">{story.headline}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section aria-labelledby="leaders" className="grid gap-3">
          <div className="flex items-baseline justify-between">
            <h2 id="leaders" className="section-title">TradeHax Ratings: strongest and weakest setups</h2>
            <Link href="/tickers/" className="text-xs text-muted-foreground hover:text-foreground">All tickers →</Link>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {(["bullish", "bearish"] as const).map((side) => (
              <div key={side} className="min-w-0">
                <p className={side === "bullish" ? "mb-2 text-[12px] font-semibold text-bullish" : "mb-2 text-[12px] font-semibold text-bearish"}>{side === "bullish" ? "Highest rated" : "Lowest rated"}</p>
                <div className="swipe-row" style={{ ["--cols" as string]: 3 }}>
                  {leaders[side].map((row) => <WatchCard key={row.symbol} row={row} />)}
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <NetPremiumModule />
          <GammaModule />
        </div>

        <TrustStrip generatedAt={generatedAt} track={track} datasets={datasets} />
      </div>
    </main>
  );
}
