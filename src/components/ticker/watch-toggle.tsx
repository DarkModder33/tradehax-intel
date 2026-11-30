"use client";

import { Star } from "lucide-react";
import { useWatchlist } from "@/components/use-watchlist";
import { cn } from "@/lib/utils";

export function WatchToggle({ symbol }: { symbol: string }) {
  const [symbols, setSymbols] = useWatchlist();
  const toggle = (value: string) => setSymbols(symbols.includes(value) ? symbols.filter((item) => item !== value) : [...symbols, value]);
  const on = symbols.includes(symbol);
  return (
    <button type="button" onClick={() => toggle(symbol)} aria-pressed={on} className={cn("btn-ghost h-9 gap-1.5 px-3 text-[13px]", on && "text-gold")}>
      <Star className={cn("size-4", on && "fill-current")} />
      {on ? "On watchlist" : "Add to watchlist"}
    </button>
  );
}
