/** Build-time snapshot, computed once per build. Server components only. */
import { loadBundle } from "./build-data";
import { computeSnapshot, type Snapshot } from "./snapshot-core";

export type { Snapshot, TickerInfo } from "./snapshot-core";
export { ETF_GROUPS } from "./snapshot-core";

let memo: Snapshot | null = null;

export function snapshot(): Snapshot {
  if (!memo) memo = computeSnapshot(loadBundle());
  return memo;
}

/** Sector and cap per ticker for client filters (small: only tickers the site covers or alerts on). */
export function tickerMetaMap(): Record<string, { sector?: string; mcap?: number | null; name?: string }> {
  const { info } = snapshot();
  return Object.fromEntries(Object.values(info).map((row) => [row.symbol, { sector: row.sector ?? undefined, mcap: row.mcap, name: row.name }]));
}

export interface BoardRowData {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  rating: number | null;
  label: string;
  reason: string | null;
}

/** Compact per-ticker rows (price, day change, rating, top reason) for client widgets. */
export function boardRows(): Record<string, BoardRowData> {
  const { info, ratings, bundle } = snapshot();
  const out: Record<string, BoardRowData> = {};
  const series = bundle.options?.stale ? {} : bundle.options?.series ?? {};
  for (const [symbol, rating] of Object.entries(ratings)) {
    const row = info[symbol];
    const days = (series[symbol] ?? []).filter((day) => typeof day.spot === "number" && day.spot > 0);
    const last = days.at(-1);
    const prev = days.at(-2);
    const change = row?.change ?? (last?.spot && prev?.spot ? ((last.spot - prev.spot) / prev.spot) * 100 : null);
    const top = [...rating.bullish, ...rating.bearish].sort((a, b) => Math.abs(b.value * b.weight) - Math.abs(a.value * a.weight))[0];
    out[symbol] = { symbol, name: row?.name ?? symbol, price: row?.price ?? row?.quotePrice ?? null, change: change != null ? Math.round(change * 100) / 100 : null, rating: rating.rating, label: rating.label, reason: top?.reason ?? null };
  }
  return out;
}
