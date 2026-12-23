/**
 * Snapshot core: Market Pulse, per-ticker ratings and ticker metadata from a bundle of the
 * published datasets. Pure and alias-free, so the data job can import it with
 * `node --experimental-strip-types` to log daily history.
 */
import { DEFAULT_UNIVERSE } from "../live/universe.ts";
import type { Alert } from "../alerts/feed.ts";
import type { Bundle, OptionsDay, UniverseRow } from "./build-data.ts";
import { breadthComponent, darkPoolComponent, flowComponent, gammaComponent, latestFull, marketPulse, volatilityComponent, type Pulse } from "./pulse.ts";
import { rateTicker, type Rating } from "./rating.ts";

/** ETFs are not in the Nasdaq stock screener, so their group is labeled here. */
export const ETF_GROUPS: Record<string, { name: string; sector: string }> = {
  SPY: { name: "SPDR S&P 500 ETF", sector: "Index ETF" },
  QQQ: { name: "Invesco QQQ (Nasdaq-100)", sector: "Index ETF" },
  IWM: { name: "iShares Russell 2000 ETF", sector: "Index ETF" },
  DIA: { name: "SPDR Dow Jones Industrial ETF", sector: "Index ETF" },
  XLK: { name: "Technology Select Sector SPDR", sector: "Technology" },
  XLF: { name: "Financial Select Sector SPDR", sector: "Finance" },
  XLE: { name: "Energy Select Sector SPDR", sector: "Energy" },
  XLV: { name: "Health Care Select Sector SPDR", sector: "Health Care" },
  XLY: { name: "Consumer Discretionary Select Sector SPDR", sector: "Consumer Discretionary" },
  XLI: { name: "Industrial Select Sector SPDR", sector: "Industrials" },
  XLB: { name: "Materials Select Sector SPDR", sector: "Basic Materials" },
  XLU: { name: "Utilities Select Sector SPDR", sector: "Utilities" },
  XLRE: { name: "Real Estate Select Sector SPDR", sector: "Real Estate" },
  XLC: { name: "Communication Services Select Sector SPDR", sector: "Telecommunications" },
  GLD: { name: "SPDR Gold Shares", sector: "Commodity ETF" },
  TLT: { name: "iShares 20+ Year Treasury Bond ETF", sector: "Bond ETF" },
  HYG: { name: "iShares High Yield Corporate Bond ETF", sector: "Bond ETF" },
  SMH: { name: "VanEck Semiconductor ETF", sector: "Technology" },
  BRKB: { name: "Berkshire Hathaway Inc. Class B", sector: "Finance" },
};

export interface TickerInfo {
  symbol: string;
  name: string;
  sector: string | null;
  industry: string | null;
  mcap: number | null;
  price: number | null;
  change: number | null;
  /** Price from the same screener row as `change`, so the two always match. */
  quotePrice: number | null;
}

export interface Snapshot {
  bundle: Bundle;
  pulse: Pulse;
  info: Record<string, TickerInfo>;
  ratings: Record<string, Rating>;
  spots: Record<string, number>;
  generatedAt: string | null;
}

function cleanName(name: string | undefined, symbol: string): string {
  return (name ?? symbol).replace(/\s+(Common Stock|Class A Common Stock|Class A Ordinary Shares|Ordinary Shares|Common Shares)\s*$/i, "").trim() || symbol;
}

export function insiderCounts(bundle: Bundle, symbol: string, now: Date, days = 30) {
  let buys = 0;
  let sells = 0;
  for (const row of bundle.insiders?.rows ?? []) {
    const trade = row.trade;
    if (!trade || String(trade.ticker ?? "").toUpperCase() !== symbol) continue;
    if (now.getTime() - Date.parse(`${row.filed ?? ""}T00:00:00Z`) > days * 86_400_000) continue;
    if (trade.code === "P") buys += 1;
    else if (trade.code === "S") sells += 1;
  }
  return { buys, sells };
}

export function congressCounts(bundle: Bundle, symbol: string, now: Date, days = 60) {
  let buys = 0;
  let sells = 0;
  for (const row of bundle.congress?.rows ?? []) {
    if (String(row.ticker ?? "").toUpperCase() !== symbol) continue;
    if (now.getTime() - Date.parse(`${row.transactionDate ?? ""}T00:00:00Z`) > days * 86_400_000) continue;
    if (/purchase/i.test(row.type ?? "")) buys += 1;
    else if (/sale/i.test(row.type ?? "")) sells += 1;
  }
  return { buys, sells };
}

export function computeSnapshot(bundle: Bundle): Snapshot {
  const universeRows: UniverseRow[] = bundle.universe?.rows ?? [];
  const bySymbol = new Map(universeRows.map((row) => [row.symbol.toUpperCase(), row]));
  const series: Record<string, OptionsDay[]> = bundle.options?.stale ? {} : bundle.options?.series ?? {};
  const technicals = bundle.technicals?.rows ?? {};
  const spots: Record<string, number> = {};
  for (const symbol of DEFAULT_UNIVERSE) {
    const day = latestFull(series[symbol]) ?? series[symbol]?.at(-1);
    const fromUniverse = bySymbol.get(symbol)?.price;
    const spot = day?.spot ?? fromUniverse ?? null;
    if (typeof spot === "number" && spot > 0) spots[symbol] = spot;
  }
  const info: Record<string, TickerInfo> = {};
  const add = (symbol: string) => {
    const row = bySymbol.get(symbol) ?? bySymbol.get(symbol === "BRKB" ? "BRK.B" : symbol);
    const etf = ETF_GROUPS[symbol];
    info[symbol] = {
      symbol,
      name: etf?.name ?? cleanName(row?.name, symbol),
      sector: etf?.sector ?? row?.sector ?? null,
      industry: row?.industry ?? null,
      mcap: row?.mcap ?? null,
      price: spots[symbol] ?? row?.price ?? null,
      change: row?.change ?? null,
      quotePrice: row?.price ?? null,
    };
  };
  for (const symbol of DEFAULT_UNIVERSE) add(symbol);
  for (const alert of bundle.alerts?.alerts ?? []) if (!info[alert.ticker]) add(alert.ticker);

  const now = new Date(bundle.manifest?.generatedAt ?? Date.now());
  const alertsBy = new Map<string, Alert[]>();
  for (const alert of bundle.alerts?.alerts ?? []) {
    const list = alertsBy.get(alert.ticker) ?? [];
    list.push(alert);
    alertsBy.set(alert.ticker, list);
  }
  const ratings: Record<string, Rating> = {};
  for (const symbol of DEFAULT_UNIVERSE) {
    ratings[symbol] = rateTicker({
      symbol,
      spot: spots[symbol] ?? null,
      technicals: technicals[symbol],
      options: series[symbol],
      alerts: alertsBy.get(symbol),
      insiderNet: insiderCounts(bundle, symbol, now),
      congressNet: congressCounts(bundle, symbol, now),
      now,
    });
  }

  const spyIv = bundle.iv?.meta?.stale || bundle.iv?.meta?.unavailable ? null : bundle.iv?.rows.find((row) => row.symbol === "SPY")?.iv30 ?? null;
  const weeks = (bundle.ats?.rows ?? []).map((row) => row.weekStartDate).filter((value): value is string => Boolean(value)).sort();
  const pulse = marketPulse(
    [
      flowComponent(series),
      breadthComponent(universeRows, technicals, spots),
      gammaComponent(latestFull(series.SPY)),
      volatilityComponent(spyIv, bundle.ivHistory?.stale ? undefined : bundle.ivHistory?.series?.SPY),
      darkPoolComponent(weeks.at(-1) ?? null),
    ],
    bundle.manifest?.generatedAt ?? null,
  );
  return { bundle, pulse, info, ratings, spots, generatedAt: bundle.manifest?.generatedAt ?? null };
}

