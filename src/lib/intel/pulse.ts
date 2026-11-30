/**
 * Market Pulse: one 0-100 read built only from published datasets. Every component carries
 * its inputs and formula so the page can show its work. Pure functions; no I/O.
 */
import type { OptionsDay, TechnicalRow, UniverseRow } from "./build-data";

export interface PulseComponent {
  key: "flow" | "breadth" | "gamma" | "volatility" | "darkpool";
  label: string;
  /** 0-100, or null when the input is missing or cannot carry direction. */
  score: number | null;
  reading: string;
  formula: string;
  source: string;
}

export interface Pulse {
  score: number | null;
  label: string;
  components: PulseComponent[];
  asOf: string | null;
}

export const clamp = (value: number, low = 0, high = 100) => Math.min(high, Math.max(low, value));
const pct = (value: number, digits = 0) => `${(value * 100).toFixed(digits)}%`;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function pulseLabel(score: number | null): string {
  if (score == null) return "Not enough data";
  if (score >= 80) return "Strongly bullish";
  if (score >= 60) return "Moderately bullish";
  if (score > 40) return "Neutral";
  if (score > 20) return "Moderately bearish";
  return "Strongly bearish";
}

/** Latest full-chain session per symbol (net gamma computed). Partial fallback captures are skipped. */
export function latestFull(rows: OptionsDay[] | undefined): OptionsDay | null {
  const list = (rows ?? []).filter((row) => finite(row.netGex));
  return list.at(-1) ?? null;
}

export function flowComponent(series: Record<string, OptionsDay[]>): PulseComponent {
  const latest = Object.values(series).map(latestFull).filter((row): row is OptionsDay => row != null);
  const day = latest.map((row) => row.date).sort().at(-1);
  const today = latest.filter((row) => row.date === day);
  let calls = 0;
  let puts = 0;
  for (const row of today) {
    if (finite(row.callPremium) && finite(row.putPremium)) {
      calls += row.callPremium;
      puts += row.putPremium;
    }
  }
  const total = calls + puts;
  const share = total > 0 ? calls / total : null;
  return {
    key: "flow",
    label: "Options flow",
    score: share == null ? null : Math.round(clamp(50 + (share - 0.5) * 250)),
    reading: share == null ? "No full-chain session on file." : `Calls were ${pct(share)} of $${(total / 1e9).toFixed(1)}B option premium across ${today.length} tracked names on ${day}.`,
    formula: "50 + (call share of premium − 50%) × 250, clipped to 0-100. 60% calls scores 75.",
    source: "Cboe delayed option chains, daily capture",
  };
}

export function breadthComponent(universe: UniverseRow[], technicals: Record<string, TechnicalRow>, spots: Record<string, number>): PulseComponent {
  const moves = universe.filter((row) => finite(row.change));
  const up = moves.filter((row) => (row.change as number) > 0).length;
  const adv = moves.length ? up / moves.length : null;
  const tracked = Object.entries(technicals).filter(([symbol, row]) => finite(row.sma50) && finite(spots[symbol]));
  const above = tracked.filter(([symbol, row]) => spots[symbol] > (row.sma50 as number)).length;
  const trend = tracked.length ? above / tracked.length : null;
  const parts = [adv, trend].filter(finite);
  return {
    key: "breadth",
    label: "Breadth",
    score: parts.length ? Math.round((parts.reduce((sum, value) => sum + value, 0) / parts.length) * 100) : null,
    reading: [
      adv != null ? `${up.toLocaleString("en-US")} of ${moves.length.toLocaleString("en-US")} US stocks over $300M market cap rose in the latest session (${pct(adv)}).` : null,
      trend != null ? `${above} of ${tracked.length} tracked names trade above their 50-day average (${pct(trend)}).` : null,
    ].filter(Boolean).join(" ") || "No breadth file on record.",
    formula: "Average of the share of advancing stocks and the share of tracked names above their 50-day moving average, × 100.",
    source: "Nasdaq screener (daily), Alpaca SIP daily bars",
  };
}

export function gammaComponent(spy: OptionsDay | null): PulseComponent {
  const spot = spy?.spot;
  const flip = spy?.flip;
  if (!finite(spot) || !finite(flip) || spot <= 0) {
    return { key: "gamma", label: "Dealer gamma (SPY)", score: null, reading: "No SPY flip level on file.", formula: "50 + (spot − flip) / spot × 1500", source: "Cboe delayed SPY chain" };
  }
  const distance = (spot - flip) / spot;
  return {
    key: "gamma",
    label: "Dealer gamma (SPY)",
    score: Math.round(clamp(50 + distance * 1500)),
    reading: `SPY ${spot.toFixed(2)} is ${Math.abs(distance * 100).toFixed(1)}% ${distance >= 0 ? "above" : "below"} its gamma flip at ${flip.toFixed(2)}, so dealers are ${distance >= 0 ? "likely long gamma (they tend to sell rallies and buy dips, which calms moves)" : "likely short gamma (their hedging can chase moves and widen ranges)"}.`,
    formula: "50 + (spot − flip) / spot × 1500, clipped. 1% above the flip scores 65; 1% below scores 35.",
    source: "Cboe delayed SPY chain, open-interest gamma",
  };
}

export function volatilityComponent(iv30: number | null | undefined, history: [string, number, number][] | undefined): PulseComponent {
  if (!finite(iv30)) {
    return { key: "volatility", label: "Volatility", score: null, reading: "No SPY implied volatility on file.", formula: "", source: "Cboe iv30" };
  }
  const values = (history ?? []).map((row) => row[1] * 100).filter(finite);
  if (values.length >= 20) {
    const below = values.filter((value) => value < iv30).length;
    const rank = below / values.length;
    return {
      key: "volatility",
      label: "Volatility",
      score: Math.round(100 - rank * 100),
      reading: `SPY 30-day implied volatility is ${iv30.toFixed(1)}, higher than ${pct(rank)} of the ${values.length} stored sessions.`,
      formula: "100 − percentile of SPY 30-day IV within stored history. Calm markets score high.",
      source: "Cboe iv30 (stands in for the VIX, which is not in our free feeds)",
    };
  }
  return {
    key: "volatility",
    label: "Volatility",
    score: Math.round(clamp(100 - (iv30 - 12) * 5)),
    reading: `SPY 30-day implied volatility is ${iv30.toFixed(1)} (about the level the VIX tracks). Fewer than 20 sessions are stored, so a fixed scale is used.`,
    formula: "100 − (SPY IV30 − 12) × 5, clipped. IV 12 scores 100, IV 22 scores 50, IV 32 scores 0. Switches to a percentile at 20 stored sessions.",
    source: "Cboe iv30 (stands in for the VIX, which is not in our free feeds)",
  };
}

export function darkPoolComponent(weekStart: string | null): PulseComponent {
  return {
    key: "darkpool",
    label: "Dark pools",
    score: null,
    reading: `Public off-exchange data (FINRA ATS${weekStart ? `, week of ${weekStart}` : ""}) has volume but no buy or sell side, so it cannot point bullish or bearish. Shown, not scored.`,
    formula: "Not scored.",
    source: "FINRA ATS weekly, 2-4 weeks delayed",
  };
}

export function marketPulse(components: PulseComponent[], asOf: string | null): Pulse {
  const scored = components.filter((component) => component.score != null);
  const score = scored.length >= 2 ? Math.round(scored.reduce((sum, component) => sum + (component.score as number), 0) / scored.length) : null;
  return { score, label: pulseLabel(score), components, asOf };
}
