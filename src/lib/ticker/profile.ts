/** Everything a static /ticker/SYM/ page shows, from the build-time snapshot. Server only. */
import { DEFAULT_UNIVERSE } from "@/lib/live/universe";
import { loadNews, type Story } from "@/lib/news/load";
import { snapshot } from "@/lib/intel/snapshot";
import type { Rating } from "@/lib/intel/rating";
import type { OptionsDay, TechnicalRow } from "@/lib/intel/build-data";
import type { TickerInfo } from "@/lib/intel/snapshot-core";

export const TICKER_PAGES: string[] = [...DEFAULT_UNIVERSE];

export interface TickerProfile {
  symbol: string;
  info: TickerInfo | null;
  rating: Rating | null;
  technicals: TechnicalRow | null;
  iv30: number | null;
  options: OptionsDay[];
  short: { shares: number; daysToCover: number | null; changePct: number | null; settlement: string | null } | null;
  ats: { weekStart: string; notional: number; shares: number; venues: { name: string; notional: number }[] } | null;
  insiders: { filed: string; owner: string; code: string; shares: number; price: number; acquired: boolean }[];
  congress: { date: string; member: string; party: string; type: string; amount: string; url?: string }[];
  earnings: { history: { date: string; implied: number | null; realized: number | null; surprise: number | null }[]; next: { date: string; implied: number | null; avgMove: number | null } | null };
  news: Story[];
  similar: { symbol: string; name: string; rating: number | null; label: string; change: number | null }[];
  commentary: string[];
  asOf: string | null;
}

const pct = (value: number, digits = 1) => `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`;

function commentary(symbol: string, rating: Rating | null, tech: TechnicalRow | null, last: OptionsDay | null, info: TickerInfo | null): string[] {
  const lines: string[] = [];
  if (rating?.rating != null) {
    const top = rating.bullish[0];
    const drag = rating.bearish[0];
    lines.push(`${symbol} rates ${rating.rating.toFixed(1)} of 10 (${rating.label.toLowerCase()}) on the six-factor model.${top ? ` Strongest support: ${top.reason.charAt(0).toLowerCase()}${top.reason.slice(1)}.` : ""}${drag ? ` Biggest drag: ${drag.reason.charAt(0).toLowerCase()}${drag.reason.slice(1)}.` : ""}`);
  }
  if (tech?.sma50 && tech?.sma200 && info?.price) {
    const above50 = info.price >= tech.sma50;
    const above200 = info.price >= tech.sma200;
    lines.push(`Price is ${above50 ? "above" : "below"} its 50-day average and ${above200 ? "above" : "below"} its 200-day average${tech.pctFrom52wHigh != null ? `, ${Math.abs(tech.pctFrom52wHigh * 100).toFixed(1)}% under its 52-week high` : ""}.${tech.rsi14 != null ? ` RSI(14) is ${tech.rsi14.toFixed(0)}${tech.rsi14 >= 70 ? ", stretched" : tech.rsi14 <= 30 ? ", oversold" : ""}.` : ""}`);
  }
  if (last?.flip && last.spot) {
    const above = last.spot >= last.flip;
    lines.push(`In the last full options session, spot sat ${above ? "above" : "below"} the gamma flip at ${last.flip.toFixed(2)}: ${above ? "dealer hedging tends to absorb moves" : "dealer hedging can extend moves"}.`);
  }
  if (last?.callPremium && last?.putPremium) {
    const share = last.callPremium / (last.callPremium + last.putPremium);
    lines.push(`Calls took ${(share * 100).toFixed(0)}% of option premium that session.`);
  }
  return lines;
}

export function tickerProfile(symbol: string): TickerProfile {
  const snap = snapshot();
  const { bundle } = snap;
  const info = snap.info[symbol] ?? null;
  const rating = snap.ratings[symbol] ?? null;
  const technicals = bundle.technicals?.rows?.[symbol] ?? null;
  const ivRow = bundle.iv?.rows.find((row) => row.symbol === symbol);
  const options = (bundle.options?.series?.[symbol] ?? []).slice(-15);
  const shortRow = bundle.shorts?.rows.find((row) => row.symbolCode === symbol || row.symbolCode === (symbol === "BRKB" ? "BRK.B" : symbol));
  const atsRows = (bundle.ats?.rows ?? []).filter((row) => row.symbol === symbol);
  const venues = new Map<string, number>();
  for (const row of atsRows) if (row.marketParticipantName) venues.set(row.marketParticipantName, (venues.get(row.marketParticipantName) ?? 0) + (row.totalNotionalSum ?? 0));
  const insiders = (bundle.insiders?.rows ?? [])
    .filter((row) => row.trade?.ticker?.toUpperCase() === symbol)
    .slice(0, 10)
    .map((row) => ({ filed: row.filed ?? "", owner: row.trade?.owner ?? "", code: row.trade?.code ?? "", shares: row.trade?.shares ?? 0, price: row.trade?.price ?? 0, acquired: Boolean(row.trade?.acquired) }));
  const congress = (bundle.congress?.rows ?? [])
    .filter((row) => row.ticker?.toUpperCase() === symbol)
    .sort((a, b) => (b.transactionDate ?? "").localeCompare(a.transactionDate ?? ""))
    .slice(0, 10)
    .map((row) => ({ date: row.transactionDate ?? row.filed ?? "", member: row.member ?? "", party: row.party ?? "", type: row.type ?? "", amount: row.amount ?? "", url: row.url }));
  const history = (bundle.earnings?.rows ?? [])
    .filter((row) => row.sym === symbol)
    .sort((a, b) => b.reportDate.localeCompare(a.reportDate))
    .slice(0, 6)
    .map((row) => ({ date: row.reportDate, implied: row.implied ?? null, realized: row.realized ?? null, surprise: row.surprisePct ?? null }));
  const upcoming = bundle.earnings?.upcoming?.find((row) => row.sym === symbol);
  const news = loadNews().stories.filter((story) => story.ticker === symbol || story.tickers.includes(symbol)).slice(0, 6);
  const sector = info?.sector;
  const similar = sector
    ? TICKER_PAGES.filter((other) => other !== symbol && snap.info[other]?.sector === sector)
        .sort((a, b) => Math.abs(Math.log((snap.info[a]?.mcap ?? 1) / (info?.mcap ?? 1))) - Math.abs(Math.log((snap.info[b]?.mcap ?? 1) / (info?.mcap ?? 1))))
        .slice(0, 6)
        .map((other) => ({ symbol: other, name: snap.info[other]?.name ?? other, rating: snap.ratings[other]?.rating ?? null, label: snap.ratings[other]?.label ?? "Not rated", change: snap.info[other]?.change ?? null }))
    : [];
  const lastFull = [...options].reverse().find((day) => day.netGex != null) ?? null;
  return {
    symbol,
    info,
    rating,
    technicals,
    iv30: ivRow?.iv30 ?? null,
    options,
    short: shortRow?.currentShortPositionQuantity ? { shares: shortRow.currentShortPositionQuantity, daysToCover: shortRow.daysToCoverQuantity ?? null, changePct: shortRow.changePercent ?? null, settlement: shortRow.settlementDate ?? null } : null,
    ats: atsRows.length
      ? {
          weekStart: atsRows[0].weekStartDate ?? "",
          notional: atsRows.reduce((sum, row) => sum + (row.totalNotionalSum ?? 0), 0),
          shares: atsRows.reduce((sum, row) => sum + (row.totalWeeklyShareQuantity ?? 0), 0),
          venues: [...venues].map(([name, notional]) => ({ name, notional })).sort((a, b) => b.notional - a.notional).slice(0, 5),
        }
      : null,
    insiders,
    congress,
    earnings: { history, next: upcoming ? { date: upcoming.reportDate, implied: upcoming.implied ?? null, avgMove: upcoming.avgMove ?? null } : null },
    news,
    similar,
    commentary: commentary(symbol, rating, technicals, lastFull, info),
    asOf: snap.generatedAt,
  };
}

export function tickerDescription(profile: TickerProfile): string {
  const name = profile.info?.name ?? profile.symbol;
  const bits = [`${name} (${profile.symbol})`];
  if (profile.info?.change != null) bits.push(`${pct(profile.info.change, 2)} last session`);
  if (profile.rating?.rating != null) bits.push(`TradeHax rating ${profile.rating.rating.toFixed(1)}/10 ${profile.rating.label.toLowerCase()}`);
  return `${bits.join(", ")}. Free options flow, gamma levels, dark pool prints, insider and Congress trades, earnings moves and news.`;
}
