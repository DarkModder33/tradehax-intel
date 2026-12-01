"use client";

import { useLiveQuotes } from "@/components/live/use-live-quotes";
import { etTime, quoteView } from "@/lib/live/quote";
import { cn } from "@/lib/utils";
import { formatDigits } from "@/lib/format";

const pct = (value: number | null | undefined) => (value == null ? "" : `${value >= 0 ? "+" : ""}${formatDigits(value, 2)}%`);
const signed = (value: number | null | undefined) => (value == null ? "" : `${value >= 0 ? "+" : ""}${formatDigits(value, 2)}`);
const tone = (value: number | null | undefined) => ((value ?? 0) >= 0 ? "text-bullish" : "text-bearish");

const SESSION_DOT: Record<string, string> = { pre: "bg-sky-400", regular: "bg-bullish", post: "bg-violet-400", closed: "bg-muted-foreground" };

export interface StaticQuote {
  /** The price the data run used (the same one the rating reasons quote). */
  price: number | null;
  /** Last session's % change from the Nasdaq screener. */
  lastSessionPct: number | null;
  /** When the data run captured it, already formatted in ET. */
  asOf: string;
}

/**
 * Headline price for a ticker page. Live from the quote Worker with a session label (pre-market,
 * market open, after-hours, closed), the extended-hours change vs the regular close, and an
 * as-of time in ET. Before it loads, or if it fails, the data-run price shows, labelled delayed.
 */
export function LiveQuoteHeadline({ symbol, fallback }: { symbol: string; fallback: StaticQuote }) {
  const { session, quotes, failed } = useLiveQuotes([symbol]);
  const quote = quotes[symbol];
  const view = quote && session ? quoteView(quote, session) : null;

  if (!view) {
    if (fallback.price == null) return null;
    return (
      <div className="grid gap-0.5" data-quote="static">
        <p className="font-mono text-[28px] font-bold tabular-nums md:text-[32px]">
          ${formatDigits(fallback.price, 2)}{" "}
          {fallback.lastSessionPct != null ? <span className={cn("text-[14px]", tone(fallback.lastSessionPct))}>{pct(fallback.lastSessionPct)} last session</span> : null}
        </p>
        <p className="text-[11.5px] text-muted-foreground">
          <span className="pill mr-1.5 align-middle">{failed ? "Delayed" : "Loading live quote…"}</span>
          Price at the data run, {fallback.asOf}.{failed ? " Live quote unavailable right now." : ""}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-0.5" data-quote="live" data-session={view.session}>
      <p className="font-mono text-[28px] font-bold tabular-nums md:text-[32px]">
        ${formatDigits(view.price, 2)}{" "}
        <span className={cn("text-[16px]", tone(view.changePct))}>
          {signed(view.change)} ({pct(view.changePct)})
        </span>
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2 py-0.5 font-semibold text-foreground">
          <span className={cn("size-1.5 rounded-full", SESSION_DOT[view.session])} aria-hidden />
          {view.label}
        </span>
        {view.time ? <span>as of {etTime(view.time)}</span> : null}
        {view.close ? (
          <span>
            · At close <span className="font-mono text-foreground">${formatDigits(view.close.price, 2)}</span>{" "}
            <span className={tone(view.close.changePct)}>{pct(view.close.changePct)}</span>
            {view.close.time ? ` (${etTime(view.close.time)})` : ""}
          </span>
        ) : null}
        {view.extNote ? (
          <span>
            · {view.extNote.label} <span className="font-mono text-foreground">${formatDigits(view.extNote.price, 2)}</span>{" "}
            <span className={tone(view.extNote.changePct)}>{pct(view.extNote.changePct)}</span>
            {view.extNote.time ? ` (${etTime(view.extNote.time)})` : ""}
          </span>
        ) : null}
        {failed || quote?.stale ? <span className="text-gold">· Delayed: live source unavailable, showing the last good quote (fetched {etTime(quote?.fetchedAt)})</span> : null}
      </p>
      {fallback.price != null && Math.abs(fallback.price - view.price) >= 0.01 ? (
        <p className="text-[11px] text-muted-foreground">Rating and commentary below use ${formatDigits(fallback.price, 2)} from the {fallback.asOf} data run.</p>
      ) : null}
    </div>
  );
}

/** A small live % change chip for lists and cards. Falls back to the static value. */
export function LiveChange({ symbol, fallback, className }: { symbol: string; fallback: number | null; className?: string }) {
  const { session, quotes } = useLiveQuotes([symbol]);
  const quote = quotes[symbol];
  const view = quote && session ? quoteView(quote, session) : null;
  const value = view ? view.changePct : fallback;
  if (value == null) return null;
  return (
    <span className={cn(className, tone(value))} title={view ? `${view.label}${view.time ? `, as of ${etTime(view.time)}` : ""}` : "Last session (delayed)"}>
      {pct(value)}
      {view && (view.session === "pre" || view.session === "post") && view.close ? <span className="ml-0.5 text-[9px] text-muted-foreground">{view.session === "pre" ? "PM" : "AH"}</span> : null}
    </span>
  );
}
