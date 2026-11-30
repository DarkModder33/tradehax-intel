"use client";

import { useState } from "react";
import { AlertsStrip } from "@/components/alerts/feed";
import { WatchCard, type BoardRow } from "@/components/home/my-desk";
import { useWatchlist } from "@/components/use-watchlist";
import { formatDigits } from "@/lib/format";

export function WatchlistView({ board }: { board: Record<string, BoardRow> }) {
  const [symbols, setSymbols] = useWatchlist();
  const [input, setInput] = useState("");
  const [sort, setSort] = useState<"list" | "rating" | "change">("list");
  const rows = symbols.map((symbol) => board[symbol] ?? { symbol, name: "", price: null, change: null, rating: null, label: "Not covered", reason: "Not in the covered universe yet. The live ticker page still has delayed prices." });
  const sorted = sort === "list" ? rows : [...rows].sort((a, b) => (sort === "rating" ? (b.rating ?? -1) - (a.rating ?? -1) : (b.change ?? -99) - (a.change ?? -99)));
  const add = (event: React.FormEvent) => {
    event.preventDefault();
    const next = input.split(/[\s,]+/).map((value) => value.trim().toUpperCase().replace(/^\$/, "")).filter(Boolean);
    if (next.length) setSymbols([...symbols, ...next.filter((symbol) => !symbols.includes(symbol))]);
    setInput("");
  };
  const rated = rows.filter((row) => row.rating != null);
  const avg = rated.length ? rated.reduce((sum, row) => sum + (row.rating ?? 0), 0) / rated.length : null;
  return (
    <div className="grid gap-5">
      <form onSubmit={add} className="flex gap-2">
        <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Add tickers: NVDA, TSLA, SPY" aria-label="Add tickers" className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-[16px] outline-none focus:border-gold/60" />
        <button type="submit" className="btn-primary h-11 px-5">Add</button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">{symbols.length} names{avg != null ? ` · average rating ${formatDigits(avg, 1)}/10 across ${rated.length} rated` : ""}. Saved in this browser only.</p>
        <div className="flex gap-1">
          {(["list", "rating", "change"] as const).map((key) => (
            <button key={key} type="button" className={`chip h-7 capitalize ${sort === key ? "chip-active" : ""}`} onClick={() => setSort(key)} aria-pressed={sort === key}>{key === "list" ? "My order" : key}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {sorted.map((row) => (
          <WatchCard key={row.symbol} row={row} onRemove={() => setSymbols(symbols.filter((symbol) => symbol !== row.symbol))} />
        ))}
      </div>
      {symbols.length ? <AlertsStrip tickers={symbols} limit={12} title="Smart money alerts on your watchlist" sort="score" /> : null}
    </div>
  );
}
