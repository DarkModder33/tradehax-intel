"use client";

import Link from "next/link";
import { useLiveCrypto } from "@/components/live/use-live-crypto";
import { cryptoView, CRYPTO_UNIVERSE } from "@/lib/live/crypto";
import { formatDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

const DEFAULT_ROW = ["BTC", "ETH", "SOL", "XRP", "DOGE", "AVAX", "LINK", "ADA"] as const;

function priceDigits(symbol: string, price: number): number {
  if (price >= 1000) return 2;
  if (price >= 1) return 2;
  if (price >= 0.01) return 4;
  return 6;
}

/** Live 24/7 crypto tape. Coinbase primary; Polygon when the Worker plan allows. */
export function CryptoStrip({
  symbols = DEFAULT_ROW as unknown as string[],
  title = "Crypto live",
  compact = false,
}: {
  symbols?: string[];
  title?: string;
  compact?: boolean;
}) {
  const wanted = symbols.filter((s) => (CRYPTO_UNIVERSE as readonly string[]).includes(s.toUpperCase()));
  const { quotes, source, failed } = useLiveCrypto(wanted);
  const label = source?.includes("Polygon") && !failed ? "Polygon" : "Coinbase";

  return (
    <section aria-label={title} className={cn("rounded-2xl ring-1 ring-foreground/10", compact ? "px-3 py-2" : "px-4 py-3")}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">{title}</h3>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              failed ? "bg-foreground/10 text-muted-foreground" : "bg-bullish/15 text-bullish",
            )}
          >
            {failed ? "Reconnecting" : `${label} · 24/7`}
          </span>
        </div>
        <Link href="/desk/" className="text-[11px] text-muted-foreground hover:text-foreground">
          Signal desk →
        </Link>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {wanted.map((symbol) => {
          const q = quotes[symbol];
          const view = q ? cryptoView(q) : null;
          const change = view?.changePct ?? null;
          return (
            <div
              key={symbol}
              className="min-w-[7.5rem] shrink-0 rounded-xl bg-card/80 px-3 py-2 ring-1 ring-foreground/8"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-sm font-semibold">{symbol}</span>
                {change != null ? (
                  <span className={cn("font-mono text-[11px]", change >= 0 ? "text-bullish" : "text-bearish")}>
                    {change >= 0 ? "+" : ""}
                    {formatDigits(change, 2)}%
                  </span>
                ) : (
                  <span className="text-[10px] text-muted-foreground">…</span>
                )}
              </div>
              <p className="mt-0.5 font-mono text-[13px] tabular-nums">
                {view ? formatDigits(view.price, priceDigits(symbol, view.price)) : "—"}
              </p>
              {view?.bid != null && view?.ask != null && !compact ? (
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                  {formatDigits(view.bid, priceDigits(symbol, view.bid))} / {formatDigits(view.ask, priceDigits(symbol, view.ask))}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
