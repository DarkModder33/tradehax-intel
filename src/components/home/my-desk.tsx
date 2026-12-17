"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { AlertsStrip } from "@/components/alerts/feed";
import { CryptoStrip } from "@/components/live/crypto-strip";
import { useLiveQuotes } from "@/components/live/use-live-quotes";
import { quoteView } from "@/lib/live/quote";
import { useWatchlist } from "@/components/use-watchlist";
import { bestTickerPath } from "@/lib/ticker/route";
import { cn } from "@/lib/utils";
import { formatDigits } from "@/lib/format";

export interface BoardRow {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  rating: number | null;
  label: string;
  reason: string | null;
}

const STORAGE_KEY = "tradehax.watchlist";

function tone(label: string) {
  return /bullish/i.test(label) ? "text-bullish" : /bearish/i.test(label) ? "text-bearish" : "text-gold";
}

export function WatchCard({ row, onRemove }: { row: BoardRow; onRemove?: () => void }) {
  const { session, quotes } = useLiveQuotes([row.symbol]);
  const live = quotes[row.symbol] && session ? quoteView(quotes[row.symbol], session) : null;
  const price = live?.price ?? row.price;
  const change = live ? live.changePct : row.change;
  return (
    <div className="surface relative p-4">
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${row.symbol}`}
          className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
      <Link href={bestTickerPath(row.symbol)} className="block">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-base font-semibold">{row.symbol}</span>
          <span className="truncate text-[11px] text-muted-foreground">{row.name}</span>
        </div>
        <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
          <span className="text-lg">{price != null ? formatDigits(price, 2) : "—"}</span>
          {change != null ? (
            <span className={cn("text-xs", change >= 0 ? "text-bullish" : "text-bearish")}>
              {change >= 0 ? "+" : ""}
              {formatDigits(change, 2)}%
            </span>
          ) : null}
          <span className="text-[10px] text-muted-foreground">
            {live
              ? live.session === "pre" || live.session === "post"
                ? live.label
                : live.session === "regular"
                  ? "Live"
                  : live.label
              : "Delayed"}
          </span>
        </div>
        <div className={cn("mt-2 text-[12px] font-semibold", tone(row.label))}>
          {row.rating != null ? `${formatDigits(row.rating, 1)}/10 ${row.label}` : "Not rated"}
        </div>
        {row.reason ? <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{row.reason}</p> : null}
      </Link>
    </div>
  );
}

/** First screen for returning visitors: their watchlist, alerts on it, and the pulse line. No account. */
export function MyDesk({ board, pulseLine }: { board: Record<string, BoardRow>; pulseLine: string }) {
  const [symbols, setSymbols] = useWatchlist();
  const [custom, setCustom] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setCustom(Boolean(localStorage.getItem(STORAGE_KEY))), 0);
    return () => window.clearTimeout(timer);
  }, [symbols]);
  const rows = symbols.map(
    (symbol) =>
      board[symbol] ?? {
        symbol,
        name: "",
        price: null,
        change: null,
        rating: null,
        label: "Not covered",
        reason: "Open the live ticker page for delayed prices.",
      },
  );
  const suggestions = Object.keys(board)
    .filter((symbol) => !symbols.includes(symbol))
    .slice(0, 10);

  return (
    <section aria-labelledby="my-desk" className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="my-desk" className="section-title">
          {custom ? "Your desk" : "Start free: build your desk"}
        </h2>
        <p className="text-[12px] text-muted-foreground">
          {custom ? "Saved on this device. No account needed." : "Pick names to follow. They are saved in this browser only."}
        </p>
      </div>
      <p className="text-[13px] text-foreground/85">{pulseLine}</p>
      <CryptoStrip />
      <div className="swipe-row" style={{ ["--cols" as string]: 4 }}>
        {rows.map((row) => (
          <WatchCard key={row.symbol} row={row} onRemove={() => setSymbols(symbols.filter((symbol) => symbol !== row.symbol))} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-muted-foreground">Add:</span>
        {suggestions.map((symbol) => (
          <button key={symbol} type="button" className="chip" onClick={() => setSymbols([...symbols, symbol])}>
            <Plus className="mr-1 size-3" />
            {symbol}
          </button>
        ))}
        <Link href="/watchlist/" className="chip">
          Manage watchlist →
        </Link>
      </div>
      {custom ? <AlertsStrip tickers={symbols} limit={6} title="Alerts on your names" sort="score" /> : null}
    </section>
  );
}
