"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { AlertsStrip } from "@/components/alerts/feed";
import { DataBadge } from "@/components/data-badge";
import { useLiveQuotes } from "@/components/live/use-live-quotes";
import { PanelState } from "@/components/panel-state";
import { SymbolForm } from "@/components/options/symbol-form";
import { readSymbol } from "@/components/options/use-chain";
import { quoteView } from "@/lib/live/quote";
import { fetchChainSummary } from "@/lib/options/load-summary";
import type { ChainSummary } from "@/lib/options/summary";
import { formatDigits } from "@/lib/format";
import { bestTickerPath } from "@/lib/ticker/route";
import { cn } from "@/lib/utils";
import { workerConnected, workerUrl } from "@/lib/live/worker";

/** Three competitor gaps closed on one screen:
 * 1. SpotGamma-style key levels (call wall / put wall / flip / expected move)
 * 2. Unusual Whales-style net premium lean for the ticker
 * 3. Cheddar/FlowAlgo-style flow + dark-pool context in one place
 */

function money(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1e9) return `${sign}$${formatDigits(abs / 1e9, 2)}B`;
  if (abs >= 1e6) return `${sign}$${formatDigits(abs / 1e6, 1)}M`;
  if (abs >= 1e3) return `${sign}$${formatDigits(abs / 1e3, 0)}K`;
  return `${sign}$${formatDigits(abs, 0)}`;
}

interface TideRow {
  call: number;
  put: number;
  net: number;
  prints: number;
}

function LevelCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl bg-card/80 px-3 py-2.5 ring-1 ring-foreground/10">
      <p className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className={cn("mt-0.5 font-mono text-lg tabular-nums", tone)}>{value}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>
    </div>
  );
}

export function CommandDesk({ initial }: { initial?: string } = {}) {
  const [symbol, setSymbol] = useState(initial ?? readSymbol() ?? "SPY");
  const openPopout = () => {
    const url = `/command/?t=${encodeURIComponent(symbol)}&pop=1`;
    window.open(url, `tradehax-command-${symbol}`, "popup=yes,width=1100,height=800");
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SymbolForm symbol={symbol} onSubmit={setSymbol} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="chip" onClick={openPopout}>
            <ExternalLink className="mr-1 size-3.5" />
            Pop out
          </button>
          <Link href={bestTickerPath(symbol)} className="chip">
            Ticker page →
          </Link>
          <Link href={`/desk/`} className="chip">
            Signal desk →
          </Link>
          <Link href={`/gex/?t=${encodeURIComponent(symbol)}`} className="chip">
            Full GEX →
          </Link>
        </div>
      </div>

      {/* Reset ticker-specific state on selection, not in an effect. */}
      <CommandPanels key={symbol} symbol={symbol} />
    </div>
  );
}

function CommandPanels({ symbol }: { symbol: string }) {
  const [summary, setSummary] = useState<ChainSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tide, setTide] = useState<TideRow | null>(null);
  const [tideError, setTideError] = useState<string | null>(null);
  const tideMessage = workerConnected() ? tideError : "Flow worker offline — tide unavailable.";
  const live = useLiveQuotes([symbol]);
  const view = live.quotes[symbol] && live.session ? quoteView(live.quotes[symbol], live.session) : null;

  useEffect(() => {
    let stopped = false;
    fetchChainSummary(symbol)
      .then((next) => {
        if (stopped) return;
        setSummary(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (stopped) return;
        setSummary(null);
        setError(err instanceof Error ? err.message : "Gamma book did not load.");
      })
      .finally(() => {
        if (!stopped) setLoading(false);
      });
    return () => {
      stopped = true;
    };
  }, [symbol]);

  // Net premium for this ticker from the flow worker (UW Market Tide style, single name).
  useEffect(() => {
    if (!workerConnected()) return;
    let stopped = false;
    const controller = new AbortController();
    const load = async () => {
      try {
        const query = new URLSearchParams({ symbol, minPremium: "1000", limit: "400" });
        const res = await fetch(`${workerUrl()}/v1/flow?${query}`, { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error(`flow ${res.status}`);
        const body = (await res.json()) as {
          prints?: { side?: string; premium?: number; sentiment?: string; callPut?: string; right?: string }[];
        };
        const prints = body.prints ?? [];
        let call = 0;
        let put = 0;
        for (const p of prints) {
          const prem = Number(p.premium) || 0;
          const right = String(p.callPut ?? p.right ?? "").toLowerCase();
          const sent = String(p.sentiment ?? p.side ?? "").toLowerCase();
          // Approximate net: ask/bullish adds, bid/bearish subtracts when side is known.
          const signed =
            sent.includes("bull") || sent === "buy" || sent === "ask"
              ? prem
              : sent.includes("bear") || sent === "sell" || sent === "bid"
                ? -prem
                : prem;
          if (right.startsWith("p")) put += Math.abs(signed) * (signed < 0 ? -1 : 1);
          else call += Math.abs(signed) * (signed < 0 ? -1 : 1);
        }
        // Fallback when side is unknown: split by call/put premium only
        if (!prints.some((p) => p.sentiment || p.side)) {
          call = 0;
          put = 0;
          for (const p of prints) {
            const prem = Number(p.premium) || 0;
            const right = String(p.callPut ?? p.right ?? "").toLowerCase();
            if (right.startsWith("p")) put += prem;
            else call += prem;
          }
        }
        if (stopped) return;
        setTide({ call, put, net: call - put, prints: prints.length });
        setTideError(null);
      } catch (err) {
        if (stopped) return;
        setTide(null);
        setTideError(err instanceof Error ? err.message : "Tide did not load.");
      }
    };
    void load();
    const timer = window.setInterval(load, 45_000);
    return () => {
      stopped = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [symbol]);

  const regime = useMemo(() => {
    if (!summary?.levels.flip || !summary.spot) return null;
    const flip = summary.levels.flip;
    const spot = summary.spot;
    if (spot >= flip) {
      return {
        label: "Long-gamma zone",
        detail: `Spot is ${formatDigits(((spot - flip) / spot) * 100, 1)}% above the flip. Dealer hedging tends to absorb moves.`,
        tone: "text-bullish",
      };
    }
    return {
      label: "Short-gamma zone",
      detail: `Spot is ${formatDigits(((flip - spot) / spot) * 100, 1)}% below the flip. Moves can accelerate.`,
      tone: "text-bearish",
    };
  }, [summary]);

  return (
    <>
      {/* Live mark + regime */}
      <section className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
        <div className="rounded-2xl px-4 py-3 ring-1 ring-foreground/10">
          <p className="text-[11px] tracking-wide text-muted-foreground uppercase">Live mark</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <h2 className="font-mono text-2xl font-semibold">{symbol}</h2>
            <p className="font-mono text-2xl tabular-nums">
              {view?.price != null
                ? formatDigits(view.price, 2)
                : summary?.spot
                  ? formatDigits(summary.spot, 2)
                  : "—"}
            </p>
            {view?.changePct != null ? (
              <span className={cn("font-mono text-sm", view.changePct >= 0 ? "text-bullish" : "text-bearish")}>
                {view.changePct >= 0 ? "+" : ""}
                {formatDigits(view.changePct, 2)}%
              </span>
            ) : null}
            <span className="text-[11px] text-muted-foreground">{view?.label ?? "Delayed chain spot"}</span>
          </div>
          {regime ? (
            <p className={cn("mt-2 text-[13px]", regime.tone)}>
              <span className="font-medium">{regime.label}.</span> {regime.detail}
            </p>
          ) : null}
        </div>

        {/* Net premium tide — competitor gap #1 */}
        <div className="rounded-2xl px-4 py-3 ring-1 ring-foreground/10">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">Net premium (this ticker)</p>
            <RefreshCw className="size-3.5 text-muted-foreground" aria-hidden />
          </div>
          {tideMessage && !tide ? <p className="mt-2 text-[12px] text-muted-foreground">{tideMessage}</p> : null}
          {tide ? (
            <div className="mt-2 grid grid-cols-3 gap-2">
              <div>
                <p className="text-[10px] text-muted-foreground">Calls</p>
                <p className="font-mono text-sm text-bullish">{money(tide.call)}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Puts</p>
                <p className="font-mono text-sm text-bearish">{money(tide.put)}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Call − put</p>
                <p className={cn("font-mono text-sm", tide.net >= 0 ? "text-bullish" : "text-bearish")}>
                  {money(tide.net)}
                </p>
              </div>
            </div>
          ) : null}
          <p className="mt-2 text-[11px] text-muted-foreground">
            {tide
              ? `${tide.prints} recent prints · ${tide.net >= 0 ? "Call premium leads" : "Put premium leads"}. Not the full market.`
              : tideMessage ? "Premium tide unavailable." : "Loading premium tide…"}
          </p>
        </div>
      </section>

      {/* Key levels — competitor gap #2 (SpotGamma) */}
      <section>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Key levels (dealer gamma)</h3>
          {summary ? <DataBadge source={summary.source} asOf={summary.asOf} delay={summary.delay} /> : null}
        </div>
        {loading && !summary ? <PanelState kind="loading" detail="Reading the delayed options chain." /> : null}
        {error ? <PanelState kind="error" detail={error} /> : null}
        {summary ? (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <LevelCard
              label="Put wall (support)"
              value={summary.levels.putWall != null ? formatDigits(summary.levels.putWall, 2) : "n/a"}
              hint="Largest put gamma below spot"
              tone="text-bearish"
            />
            <LevelCard
              label="Gamma flip"
              value={summary.levels.flip != null ? formatDigits(summary.levels.flip, 2) : "n/a"}
              hint="Where net dealer gamma changes sign"
              tone="text-gold"
            />
            <LevelCard
              label="Call wall (resistance)"
              value={summary.levels.callWall != null ? formatDigits(summary.levels.callWall, 2) : "n/a"}
              hint="Largest call gamma above spot"
              tone="text-bullish"
            />
            <LevelCard
              label="Expected move"
              value={
                summary.expectedMove
                  ? `${formatDigits(summary.expectedMove.low, 2)} – ${formatDigits(summary.expectedMove.high, 2)}`
                  : "n/a"
              }
              hint="Nearest-expiry straddle band"
            />
          </div>
        ) : null}
        <p className="mt-2 text-[11px] text-muted-foreground">
          Same idea as SpotGamma’s walls and flip: levels dealers may defend or accelerate through. Built from the delayed chain — not a live SPX true-GEX feed.
        </p>
      </section>

      {/* Flow + dark pool context — competitor gap #3 */}
      <section>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Flow & dark pool on {symbol}</h3>
          <div className="flex gap-2 text-[11px]">
            <Link href={`/flow/?t=${encodeURIComponent(symbol)}`} className="text-muted-foreground hover:text-foreground">
              Full flow →
            </Link>
            <Link href={`/offex/?t=${encodeURIComponent(symbol)}`} className="text-muted-foreground hover:text-foreground">
              Off-exchange →
            </Link>
            <Link href={`/alerts/?t=${encodeURIComponent(symbol)}&sort=score`} className="text-muted-foreground hover:text-foreground">
              Scored alerts →
            </Link>
          </div>
        </div>
        <AlertsStrip ticker={symbol} limit={10} title="Highest-signal prints" sort="score" />
      </section>

      <p className="max-w-3xl text-[11px] leading-relaxed text-muted-foreground">
        Command packs three things competitors sell as separate products: net premium lean (Unusual Whales Market Tide),
        dealer key levels (SpotGamma walls/flip), and a single flow+dark-pool read (Cheddar Flow / FlowAlgo). Not financial
        advice. Levels and tide use delayed or polled data.
      </p>
    </>
  );
}
