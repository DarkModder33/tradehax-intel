/**
 * TradeHax Rating (0-10) for one ticker, from published data only. Each factor is a signed
 * value in [-1, 1] with a plain-English reason. The rating is 5 + 5 × weighted mean.
 * It describes current positioning; it is not a forecast or advice.
 */
import type { Alert } from "@/lib/alerts/feed";
import type { OptionsDay, TechnicalRow } from "./build-data";
import { latestFull } from "./pulse.ts";

export interface Factor {
  key: "trend" | "momentum" | "options" | "gamma" | "flow" | "filings";
  label: string;
  value: number;
  weight: number;
  reason: string;
}

export interface Rating {
  rating: number | null;
  label: "Bullish" | "Leaning bullish" | "Neutral" | "Leaning bearish" | "Bearish" | "Not enough data";
  factors: Factor[];
  bullish: Factor[];
  bearish: Factor[];
}

export const RATING_WEIGHTS: Record<Factor["key"], number> = { trend: 0.25, momentum: 0.2, options: 0.2, gamma: 0.15, flow: 0.1, filings: 0.1 };

const clip = (value: number) => Math.max(-1, Math.min(1, value));
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const pct = (value: number, digits = 1) => `${value > 0 ? "+" : ""}${(value * 100).toFixed(digits)}%`;
const usd = (value: number) => (Math.abs(value) >= 1e9 ? `$${(value / 1e9).toFixed(1)}B` : Math.abs(value) >= 1e6 ? `$${(value / 1e6).toFixed(1)}M` : Math.abs(value) >= 1e3 ? `$${Math.round(value / 1e3)}K` : `$${Math.round(value)}`);

export function ratingLabel(rating: number | null): Rating["label"] {
  if (rating == null) return "Not enough data";
  if (rating >= 6.5) return "Bullish";
  if (rating >= 5.5) return "Leaning bullish";
  if (rating > 4.5) return "Neutral";
  if (rating > 3.5) return "Leaning bearish";
  return "Bearish";
}

export interface RatingInput {
  symbol: string;
  spot: number | null;
  technicals?: TechnicalRow | null;
  options?: OptionsDay[];
  alerts?: Alert[];
  insiderNet?: { buys: number; sells: number };
  congressNet?: { buys: number; sells: number };
  now?: Date;
}

export function rateTicker(input: RatingInput): Rating {
  const factors: Factor[] = [];
  const t = input.technicals ?? {};
  const spot = input.spot;
  if (finite(spot) && (finite(t.sma50) || finite(t.sma200))) {
    const parts: string[] = [];
    let value = 0;
    let n = 0;
    for (const [label, sma] of [["50-day", t.sma50], ["200-day", t.sma200]] as const) {
      if (!finite(sma)) continue;
      const above = spot > sma;
      value += above ? 1 : -1;
      n += 1;
      parts.push(`${above ? "above" : "below"} its ${label} average (${sma.toFixed(2)})`);
    }
    factors.push({ key: "trend", label: "Trend", value: value / n, weight: RATING_WEIGHTS.trend, reason: `Price ${spot.toFixed(2)} is ${parts.join(" and ")}.` });
  }
  if (finite(t.ret1m) || finite(t.rsi14)) {
    const pieces: number[] = [];
    const words: string[] = [];
    if (finite(t.ret1m)) {
      pieces.push(clip(t.ret1m / 0.1));
      words.push(`${pct(t.ret1m)} over a month`);
    }
    if (finite(t.rsi14)) {
      pieces.push(clip((t.rsi14 - 50) / 25));
      words.push(`RSI ${t.rsi14.toFixed(0)}`);
    }
    factors.push({ key: "momentum", label: "Momentum", value: pieces.reduce((a, b) => a + b, 0) / pieces.length, weight: RATING_WEIGHTS.momentum, reason: `${words.join(", ")}.` });
  }
  const day = latestFull(input.options);
  if (day && finite(day.callPremium) && finite(day.putPremium) && day.callPremium + day.putPremium > 0) {
    const share = day.callPremium / (day.callPremium + day.putPremium);
    factors.push({ key: "options", label: "Options premium", value: clip((share - 0.5) * 4), weight: RATING_WEIGHTS.options, reason: `Calls took ${(share * 100).toFixed(0)}% of ${usd(day.callPremium + day.putPremium)} option premium on ${day.date}.` });
  }
  if (day && finite(day.spot) && finite(day.flip) && day.spot > 0) {
    const distance = (day.spot - day.flip) / day.spot;
    factors.push({
      key: "gamma",
      label: "Dealer gamma",
      value: clip(distance / 0.02),
      weight: RATING_WEIGHTS.gamma,
      reason: `Spot is ${Math.abs(distance * 100).toFixed(1)}% ${distance >= 0 ? "above" : "below"} the gamma flip at ${day.flip.toFixed(2)} (${distance >= 0 ? "dealers likely damp moves" : "dealer hedging can amplify moves"}).`,
    });
  }
  const now = input.now ?? new Date();
  const recent = (input.alerts ?? []).filter((alert) => (alert.type === "sweep" || alert.type === "block") && finite(alert.amount) && now.getTime() - Date.parse(alert.at) <= 7 * 86_400_000);
  const bull = recent.filter((alert) => alert.sentiment === "Bullish").reduce((sum, alert) => sum + (alert.amount ?? 0), 0);
  const bear = recent.filter((alert) => alert.sentiment === "Bearish").reduce((sum, alert) => sum + (alert.amount ?? 0), 0);
  if (bull + bear >= 1_000_000) {
    factors.push({ key: "flow", label: "Large prints", value: clip((bull - bear) / (bull + bear)), weight: RATING_WEIGHTS.flow, reason: `${usd(bull)} bullish vs ${usd(bear)} bearish in sweeps and blocks over 7 days.` });
  }
  const buys = (input.insiderNet?.buys ?? 0) + (input.congressNet?.buys ?? 0);
  const sells = (input.insiderNet?.sells ?? 0) + (input.congressNet?.sells ?? 0);
  if (buys + sells >= 2) {
    factors.push({ key: "filings", label: "Insider and Congress", value: clip((buys - sells) / (buys + sells)), weight: RATING_WEIGHTS.filings, reason: `${buys} purchase${buys === 1 ? "" : "s"} vs ${sells} sale${sells === 1 ? "" : "s"} in recent Form 4 and House filings.` });
  }
  if (factors.length < 3) return { rating: null, label: "Not enough data", factors, bullish: [], bearish: [] };
  const weight = factors.reduce((sum, factor) => sum + factor.weight, 0);
  const mean = factors.reduce((sum, factor) => sum + factor.value * factor.weight, 0) / weight;
  const rating = Math.round((5 + 5 * mean) * 10) / 10;
  return {
    rating,
    label: ratingLabel(rating),
    factors,
    bullish: factors.filter((factor) => factor.value > 0.1).sort((a, b) => b.value * b.weight - a.value * a.weight),
    bearish: factors.filter((factor) => factor.value < -0.1).sort((a, b) => a.value * a.weight - b.value * b.weight),
  };
}

/** Market-wide stories (sector rotation) get the Market Pulse expressed as takeaways. */
export function pulseAsRating(pulse: { score: number | null; components: { key: string; label: string; score: number | null; reading: string }[] }): Rating {
  const factors: Factor[] = pulse.components
    .filter((component) => component.score != null)
    .map((component) => ({ key: "trend", label: component.label, value: ((component.score as number) - 50) / 50, weight: 1, reason: component.reading }));
  const rating = pulse.score == null ? null : Math.round(pulse.score) / 10;
  return {
    rating,
    label: ratingLabel(rating),
    factors,
    bullish: factors.filter((factor) => factor.value > 0.1).sort((a, b) => b.value - a.value),
    bearish: factors.filter((factor) => factor.value < -0.1).sort((a, b) => a.value - b.value),
  };
}
