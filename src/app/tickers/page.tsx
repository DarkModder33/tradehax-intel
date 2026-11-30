import type { Metadata } from "next";
import Link from "next/link";
import { ModuleFrame } from "@/components/module-frame";
import { snapshot } from "@/lib/intel/snapshot";
import { TICKER_PAGES } from "@/lib/ticker/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Covered tickers: ratings, flow, gamma and dark pool pages",
  description: "Every ticker TradeHax AI covers in depth, with its six-factor rating, last session move and a full intelligence page.",
};

export default function Page() {
  const { info, ratings } = snapshot();
  const groups = new Map<string, string[]>();
  for (const symbol of TICKER_PAGES) {
    const sector = info[symbol]?.sector ?? "Other";
    groups.set(sector, [...(groups.get(sector) ?? []), symbol]);
  }
  const ordered = [...groups].sort((a, b) => b[1].length - a[1].length);
  return (
    <ModuleFrame title="Covered tickers" lede={`${TICKER_PAGES.length} names with full pages: price, rating, flow, gamma, dark pool, insider and Congress trades, earnings and news.`}>
      {ordered.map(([sector, symbols]) => (
        <section key={sector}>
          <h2 className="section-title mb-2">{sector}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {symbols
              .sort((a, b) => (ratings[b]?.rating ?? 0) - (ratings[a]?.rating ?? 0))
              .map((symbol) => {
                const row = info[symbol];
                const rating = ratings[symbol];
                return (
                  <Link key={symbol} href={`/ticker/${symbol}/`} className="surface px-3 py-2.5 transition hover:-translate-y-0.5">
                    <p className="flex items-baseline justify-between font-mono text-[14px] font-semibold">
                      {symbol}
                      {row?.change != null ? <span className={cn("text-[11px]", row.change >= 0 ? "text-bullish" : "text-bearish")}>{row.change >= 0 ? "+" : ""}{row.change.toFixed(2)}%</span> : null}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">{row?.name ?? symbol}</p>
                    <p className="mt-1 text-[11.5px]">{rating?.rating != null ? `${rating.rating.toFixed(1)}/10 · ${rating.label}` : "Not rated"}</p>
                  </Link>
                );
              })}
          </div>
        </section>
      ))}
    </ModuleFrame>
  );
}
