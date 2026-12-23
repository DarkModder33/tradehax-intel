"use client";

import { useEffect, useMemo, useState } from "react";
import { DataBadge } from "@/components/data-badge";
import { SymbolForm } from "@/components/options/symbol-form";
import { useOptionSymbol } from "@/components/options/use-chain";
import { useLiveQuotes } from "@/components/live/use-live-quotes";
import { fetchChainSummary } from "@/lib/options/load-summary";
import { evaluateScalpSetups, SCALP_FEED_LABELS, type ScalpFeed } from "@/lib/options/scalp-setups";
import type { ChainSummary } from "@/lib/options/summary";
import { usEquitySession } from "@/lib/market/session";
import { cn } from "@/lib/utils";
import { quoteEnabled } from "@/lib/live/quote";
import { formatDigits } from "@/lib/format";

function minutesToClose(now: Date): number | null {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  if (weekday === "Sat" || weekday === "Sun") return null;
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const close = 16 * 60;
  const current = hour * 60 + minute;
  return current >= 9 * 60 + 30 && current < close ? close - current : null;
}

function ageMs(asOf: string | null | undefined, now: number): number | null {
  const stamp = asOf ? Date.parse(asOf) : NaN;
  return Number.isFinite(stamp) ? Math.max(0, now - stamp) : null;
}

function PriceMap({ summary, price, priceLabel }: { summary: ChainSummary; price: number; priceLabel: string }) {
  const candidates = [
    { key: "put", label: "Put wall", value: summary.levels.putWall, color: "bg-bearish", top: "top-2" },
    { key: "low", label: "Expected low", value: summary.expectedMove?.low, color: "bg-gold", top: "top-10" },
    { key: "flip", label: "Gamma flip", value: summary.levels.flip, color: "bg-gold", top: "top-2" },
    { key: "spot", label: priceLabel, value: price, color: "bg-foreground", top: "top-10" },
    { key: "magnet", label: "GEX magnet", value: summary.levels.magnet, color: "bg-blue-400", top: "top-2" },
    { key: "high", label: "Expected high", value: summary.expectedMove?.high, color: "bg-gold", top: "top-10" },
    { key: "call", label: "Call wall", value: summary.levels.callWall, color: "bg-bullish", top: "top-2" },
  ].filter((item): item is typeof item & { value: number } => typeof item.value === "number" && Number.isFinite(item.value) && item.value > 0);
  if (candidates.length < 2) return null;
  const low = Math.min(...candidates.map((item) => item.value));
  const high = Math.max(...candidates.map((item) => item.value));
  const pad = Math.max((high - low) * 0.08, price * 0.001);
  const min = low - pad;
  const max = high + pad;
  return (
    <section className="surface p-4" aria-label="Spot relative to gamma levels">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="section-title">Price map · {summary.symbol}</h3>
        <p className="font-mono text-[12px]">Spot {price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
      </div>
      <div className="relative mx-2 mt-14 mb-16 h-2 rounded-full bg-white/10">
        {candidates.map((mark) => {
          const left = Math.min(98, Math.max(2, ((mark.value - min) / (max - min)) * 100));
          return (
            <div key={mark.key} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${left}%` }}>
              <div className={cn("mx-auto h-5 w-[3px] rounded-full", mark.color)} />
              <div className={cn("absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center font-mono text-[10px]", mark.top)}>
                <span className="block text-muted-foreground">{mark.label}</span>
                <span>{mark.value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">Estimated levels from delayed open-interest data; they are context, not executable triggers or confirmed dealer positioning.</p>
    </section>
  );
}

export function ScalpSetupsBoard() {
  const [symbol, setSymbol] = useOptionSymbol();
  return <ScalpPanels key={symbol} symbol={symbol} setSymbol={setSymbol} />;
}
function ScalpPanels({ symbol, setSymbol }: { symbol: string; setSymbol: (symbol: string) => void }) {
  const [summary, setSummary] = useState<ChainSummary | null>(null);
  const [chainError, setChainError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const live = useLiveQuotes([symbol]);
  const quote = live.quotes[symbol];
  const quoteFresh = Boolean(
    quote &&
    quote.live &&
    !quote.stale &&
    !quote.error &&
    ageMs(quote.fetchedAt, now) != null &&
    (ageMs(quote.fetchedAt, now) as number) < 90_000
  );
  const sessionOpen = live.session ? live.session === "regular" : usEquitySession(new Date(now)).status === "open";
  const currentPrice = quoteFresh && quote
    ? (live.session === "pre" || live.session === "post" ? quote.ext?.price ?? quote.regularClose : quote.regularClose)
    : summary?.spot ?? 0;
  const optionsAge = ageMs(summary?.asOf, now);
  const optionsFresh = Boolean(summary && optionsAge != null && optionsAge <= 30 * 60_000);
  const evaluation = useMemo(() => evaluateScalpSetups({
    symbol,
    marketOpen: sessionOpen && quoteFresh,
    minutesToClose: minutesToClose(new Date(now)),
    positiveGamma: summary && optionsFresh ? summary.levels.netGex > 0 : null,
    feeds: {
      "options-chain": optionsFresh,
      "live-quote": quoteFresh,
      // The current worker's 1-minute bars are delayed; no real-time pattern confirmation is exposed.
      "intraday-bars": false,
      vwap: false,
      "option-nbbo": false,
      "opra-flow": false,
      "order-flow": false,
      calendar: false,
      "live-iv": false,
    },
  }), [symbol, sessionOpen, quoteFresh, summary, optionsFresh, now]);

  useEffect(() => {
    let active = true;
    const load = () => {
      setLoading(true);
      void fetchChainSummary(symbol).then((next) => {
        if (!active) return;
        setSummary(next);
        setChainError(null);
      }).catch((error: unknown) => {
        if (!active) return;
        setSummary(null);
        setChainError(error instanceof Error ? error.message : "The delayed options chain could not be loaded.");
      }).finally(() => {
        if (active) setLoading(false);
      });
    };
    load();
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 5 * 60_000);
    return () => {
      active = false;
      window.clearInterval(poll);
    };
  }, [symbol]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const availableFeeds = useMemo(() => ({
    "options-chain": optionsFresh,
    "live-quote": quoteFresh,
    "intraday-bars": false,
    vwap: false,
    "option-nbbo": false,
    "opra-flow": false,
    "order-flow": false,
    calendar: false,
    "live-iv": false,
  }), [optionsFresh, quoteFresh]);
  const feedList = Object.entries(SCALP_FEED_LABELS) as [ScalpFeed, string][];
  const readyCount = feedList.filter(([feed]) => availableFeeds[feed]).length;

  return (
    <div className="grid gap-4">
      <section className="surface grid gap-3 p-4 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <h2 className="section-title">Live setup readiness</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
            Deterministic playbook gates, not trade recommendations. This build only has delayed options-chain estimates and a headline quote; the intraday confirmation feeds are not connected, so a green entry signal is intentionally impossible.
          </p>
        </div>
        <SymbolForm symbol={symbol} onSubmit={setSymbol} />
        <div className="grid grid-cols-2 gap-2 text-[12px] md:col-span-2 md:grid-cols-4">
          <Metric label="Underlying" value={symbol} />
          <Metric label="Estimated gamma" value={summary ? summary.levels.regime : loading ? "Loading" : "Unavailable"} />
          <Metric label="Net GEX / 1%" value={summary ? summary.levels.netGex.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "—"} />
          <Metric label="Live quote" value={quoteFresh && quote ? `${formatDigits(currentPrice, 2)} · ${quote.source}` : "Unavailable / stale"} />
        </div>
      </section>

      {summary ? <DataBadge source={summary.source} asOf={summary.asOf} delay={summary.delay || "delayed chain"} /> : null}
      {chainError ? <p role="status" className="rounded-lg border border-bearish/40 bg-bearish/10 px-4 py-3 text-[13px]">{chainError}</p> : null}

      {summary && currentPrice > 0 ? <PriceMap summary={summary} price={currentPrice} priceLabel={quoteFresh ? "Live quote" : "Chain spot"} /> : null}

      <section className="surface grid gap-3 p-4" aria-label="Required data feed status">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="section-title">Feed coverage</h3>
          <span className="font-mono text-[11px] text-muted-foreground">{readyCount}/{feedList.length} available · coverage only, not win probability</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="Available required feeds" aria-valuemin={0} aria-valuemax={feedList.length} aria-valuenow={readyCount}>
          <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${(readyCount / feedList.length) * 100}%` }} />
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {feedList.map(([feed, label]) => (
            <div key={feed} className="flex items-start gap-2 text-[11px]">
              <span className={cn("mt-1 size-2 shrink-0 rounded-full", availableFeeds[feed] ? "bg-bullish" : "bg-bearish")} aria-hidden="true" />
              <span className={availableFeeds[feed] ? "text-foreground" : "text-muted-foreground"}>{label}</span>
              <span className="ml-auto">{availableFeeds[feed] ? "available" : "missing"}</span>
            </div>
          ))}
        </div>
        {!quoteEnabled() ? <p className="text-[11px] text-gold">The live quote provider is disabled in this deployment.</p> : null}
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        {evaluation.map(({ setup, status, readyFeeds, totalFeeds, reasons }) => {
          const blocked = status === "BLOCKED";
          return (
            <article key={setup.id} className="surface grid gap-3 p-4" aria-labelledby={`scalp-setup-${setup.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="eyebrow">Setup {String(setup.id).padStart(2, "0")} · {setup.family}</p>
                  <h3 id={`scalp-setup-${setup.id}`} className="mt-1 text-[14px] font-semibold">{setup.name}</h3>
                </div>
                <span className={cn(
                  "rounded-full border px-2 py-1 text-[9px] font-semibold tracking-wide",
                  blocked ? "border-bearish/40 text-bearish" : status === "ENTRY UNCONFIRMED" ? "border-gold/40 text-gold" : "border-white/15 text-muted-foreground",
                )}>{status}</span>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[10px] text-muted-foreground"><span>Required feed coverage</span><span>{readyFeeds}/{totalFeeds}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className={cn("h-full rounded-full", readyFeeds === totalFeeds ? "bg-bullish" : "bg-gold")} style={{ width: `${(readyFeeds / totalFeeds) * 100}%` }} />
                </div>
              </div>
              <div className="grid gap-2 text-[11px] leading-relaxed">
                <p><span className="text-muted-foreground">Entry rule: </span>{setup.entry}</p>
                <p><span className="text-muted-foreground">Structure: </span>{setup.structure}</p>
                <p><span className="text-muted-foreground">Exit rule: </span>{setup.exit}</p>
              </div>
              {reasons.length ? (
                <ul className="grid gap-1 border-t border-white/10 pt-2 text-[10px] leading-relaxed text-muted-foreground">
                  {reasons.slice(0, 4).map((reason) => <li key={reason}>• {reason}</li>)}
                  {reasons.length > 4 ? <li>+ {reasons.length - 4} more missing/gating checks</li> : null}
                </ul>
              ) : null}
            </article>
          );
        })}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Universal controls: SPY/QQQ/SPX only; directional setups are blocked in the final 45 minutes because explosive momentum is not measured; positive-gamma credit setups are blocked when estimated net GEX is negative. A proposed setup still needs a separate entry-confirmation stage. These rules do not place orders or manage positions.
      </p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 px-3 py-2">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-mono text-[12px]">{value}</p>
    </div>
  );
}
