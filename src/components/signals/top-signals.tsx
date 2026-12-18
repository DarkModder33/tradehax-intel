"use client";

import Link from "next/link";
import { useMemo } from "react";
import { describeAgreement, rankSignals } from "@/lib/indicators/agreement";
import { TIMEFRAME_LABEL, type Direction, type Signal, type Timeframe } from "@/lib/indicators/types";
import { useLiveQuotes } from "@/components/live/use-live-quotes";
import { quoteView } from "@/lib/live/quote";
import { bestTickerPath } from "@/lib/ticker/route";
import { formatDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface Play {
  symbol: string;
  direction: Direction;
  probability: number;
  timeframe: Timeframe | "board";
  why: string;
  action: string;
  agreement?: string;
  significant?: boolean;
}

function actionFor(direction: Direction, probability: number): string {
  if (direction === "neutral") return "Wait — mixed readings, no clear edge.";
  if (probability >= 72) {
    return direction === "bullish"
      ? "Strong lean higher. Watch for continuation; size small if you trade it."
      : "Strong lean lower. Watch for follow-through; size small if you trade it.";
  }
  if (probability >= 60) {
    return direction === "bullish"
      ? "Mild bullish lean. Confirm on a higher timeframe before acting."
      : "Mild bearish lean. Confirm on a higher timeframe before acting.";
  }
  return "Soft lean only. Better as context than a trade idea.";
}

function whyFrom(signal: Signal): string {
  const top = [...signal.factors].sort((a, b) => Math.abs(b.score) - Math.abs(a.score))[0];
  if (signal.summary?.trim()) return signal.summary.trim().slice(0, 140);
  if (top?.detail) return top.detail.slice(0, 140);
  return `${TIMEFRAME_LABEL[signal.timeframe]} model leans ${signal.direction}.`;
}

/** Build the clearest plays from a dashboard signal set. */
export function buildPlays(signals: Signal[], limit = 6): Play[] {
  const bySymbol = new Map<string, Signal[]>();
  for (const signal of signals) {
    if (signal.direction === "neutral") continue;
    const list = bySymbol.get(signal.symbol) ?? [];
    list.push(signal);
    bySymbol.set(signal.symbol, list);
  }

  const plays: Play[] = [];
  for (const [symbol, peers] of bySymbol) {
    const agreement = describeAgreement(peers);
    if (agreement.direction === "split" || agreement.direction === "neutral") continue;
    const ranked = rankSignals(peers.filter((s) => s.direction === agreement.direction));
    const best = ranked[0];
    if (!best || best.probability < 55) continue;
    plays.push({
      symbol,
      direction: agreement.direction as Direction,
      probability: best.probability,
      timeframe: best.timeframe,
      why: whyFrom(best),
      action: actionFor(agreement.direction as Direction, best.probability),
      agreement: agreement.label,
      significant: agreement.aligned >= 3 && best.probability >= 65,
    });
  }

  return plays
    .sort((a, b) => {
      const sig = Number(Boolean(b.significant)) - Number(Boolean(a.significant));
      if (sig) return sig;
      return b.probability - a.probability || a.symbol.localeCompare(b.symbol);
    })
    .slice(0, limit);
}

function PlayCard({
  play,
  price,
  changePct,
  onAdd,
}: {
  play: Play;
  price: number | null;
  changePct: number | null;
  onAdd?: (symbol: string) => void;
}) {
  const bull = play.direction === "bullish";
  return (
    <article
      className={cn(
        "flex min-w-[16rem] max-w-[20rem] shrink-0 flex-col gap-2 rounded-2xl px-4 py-3 ring-1",
        bull ? "bg-bullish/5 ring-bullish/25" : "bg-bearish/5 ring-bearish/25",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Link href={bestTickerPath(play.symbol)} className="font-mono text-base font-semibold hover:text-gold">
              {play.symbol}
            </Link>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
                bull ? "bg-bullish/20 text-bullish" : "bg-bearish/20 text-bearish",
              )}
            >
              {bull ? "Bullish" : "Bearish"}
            </span>
            {play.significant ? (
              <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-medium text-gold">Top pick</span>
            ) : null}
          </div>
          <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">
            {price != null ? formatDigits(price, 2) : "—"}
            {changePct != null ? (
              <span className={cn("ml-1.5", changePct >= 0 ? "text-bullish" : "text-bearish")}>
                {changePct >= 0 ? "+" : ""}
                {formatDigits(changePct, 2)}%
              </span>
            ) : null}
          </p>
        </div>
        <div className="text-right">
          <p className="font-serif text-2xl leading-none tabular-nums">{play.probability}<span className="text-sm text-muted-foreground">%</span></p>
          <p className="mt-0.5 text-[10px] tracking-wide text-muted-foreground uppercase">
            {play.timeframe === "board" ? "Board" : TIMEFRAME_LABEL[play.timeframe]}
          </p>
        </div>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
        <div
          className={cn("h-full rounded-full", bull ? "bg-bullish" : "bg-bearish")}
          style={{ width: `${Math.min(100, play.probability)}%` }}
        />
      </div>

      <p className="text-[12.5px] leading-snug text-foreground/90">{play.why}</p>
      <p className="text-[12px] leading-snug text-muted-foreground">{play.action}</p>
      {play.agreement ? <p className="text-[11px] text-muted-foreground">{play.agreement}</p> : null}

      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
        <Link href={bestTickerPath(play.symbol)} className="chip text-[11px]">
          Open →
        </Link>
        {onAdd ? (
          <button type="button" className="chip text-[11px]" onClick={() => onAdd(play.symbol)}>
            Add to desk
          </button>
        ) : null}
        <Link href={`/desk/?focus=${play.symbol}`} className="chip text-[11px]">
          Score it
        </Link>
      </div>
    </article>
  );
}

/**
 * High-conviction digest for the signal desk.
 * One card per name: bias, confidence, why, and what to do — no factor soup up front.
 */
export function TopSignals({
  signals,
  onAdd,
  title = "Top signals right now",
  limit = 6,
}: {
  signals: Signal[];
  onAdd?: (symbol: string) => void;
  title?: string;
  limit?: number;
}) {
  const plays = useMemo(() => buildPlays(signals, limit), [signals, limit]);
  const symbols = plays.map((p) => p.symbol);
  const live = useLiveQuotes(symbols);

  if (!plays.length) {
    return (
      <section aria-label={title} className="rounded-2xl px-4 py-3 ring-1 ring-foreground/10">
        <h3 className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">{title}</h3>
        <p className="mt-2 text-[13px] text-muted-foreground">
          No high-conviction leans yet. Add a few liquid names to the desk and wait for the models to score them.
        </p>
      </section>
    );
  }

  return (
    <section aria-label={title} className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">{title}</h3>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Highest agreement across timeframes. Not advice — a shortlist to review.
          </p>
        </div>
        <p className="text-[11px] text-muted-foreground">{plays.length} play{plays.length === 1 ? "" : "s"}</p>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {plays.map((play) => {
          const q = live.quotes[play.symbol];
          const view = q && live.session ? quoteView(q, live.session) : null;
          return (
            <PlayCard
              key={play.symbol}
              play={play}
              price={view?.price ?? null}
              changePct={view?.changePct ?? null}
              onAdd={onAdd}
            />
          );
        })}
      </div>
    </section>
  );
}
