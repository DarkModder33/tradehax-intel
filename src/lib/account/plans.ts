/** Plans, prices and which features are Pro. Pure, so the pricing page and gates share one source. */

export type Plan = "free" | "pro";
export type Interval = "month" | "year";

export const PRICE = { month: 29, year: 249 } as const;
export const TRIAL_DAYS = 7;
export const FREE_AI_DAILY = 5;

/** Annual saving against 12 monthly payments, rounded to whole dollars and percent. */
export function annualSaving(): { dollars: number; percent: number; perMonth: number } {
  const full = PRICE.month * 12;
  return { dollars: full - PRICE.year, percent: Math.round(((full - PRICE.year) / full) * 100), perMonth: Math.round((PRICE.year / 12) * 100) / 100 };
}

export type Feature = "live-tape" | "score-filters" | "gamma-simulator" | "ai-unlimited" | "watch-notify" | "ad-free";

export const PRO_FEATURES: Record<Feature, { title: string; pitch: string }> = {
  "live-tape": { title: "Live alert tape", pitch: "New sweeps, blocks and dark-pool prints stream in every 30 seconds instead of waiting for the next data run." },
  "score-filters": { title: "Smart Money Score filters", pitch: "Sort by score and hide everything under your threshold, so only the strongest prints are left." },
  "gamma-simulator": { title: "Full gamma tools", pitch: "The dealer hedging simulator (drag price and see how much stock dealers may have to buy or sell) and the strike-by-expiry gamma heatmap." },
  "ai-unlimited": { title: "Unlimited AI Analyst", pitch: `Free visitors get ${FREE_AI_DAILY} AI answers a day. Pro removes the daily cap (fair use).` },
  "watch-notify": { title: "Watchlist notifications", pitch: "Browser notifications and sound when a print hits one of your alert rules." },
  "ad-free": { title: "No ads", pitch: "Pro members never see ads anywhere on the site." },
};

export function can(plan: Plan, feature: Feature): boolean {
  void feature;
  return plan === "pro";
}

export interface CompareRow {
  label: string;
  free: string | boolean;
  pro: string | boolean;
}

/** The pricing comparison. Keep it honest: nothing here is real-time, and the table says so. */
export const COMPARE: CompareRow[] = [
  { label: "Market news, ticker pages, Market Pulse, daily outlook", free: true, pro: true },
  { label: "Smart money alerts with the 0-100 score and reasons", free: "Updated each data run (about every 30 min in market hours)", pro: "Live tape, refreshed every 30 s" },
  { label: "Smart Money Score filters and sort", free: false, pro: true },
  { label: "Gamma levels, gamma flip and strike chart", free: true, pro: true },
  { label: "Dealer hedging simulator and gamma heatmap", free: false, pro: true },
  { label: "AI Analyst questions", free: `${FREE_AI_DAILY} a day`, pro: "Unlimited (fair use)" },
  { label: "Watchlist and alert rules", free: true, pro: true },
  { label: "Browser notifications and sound for alert rules", free: false, pro: true },
  { label: "Ads", free: "Labeled ads on articles", pro: "None" },
  { label: "Data delay", free: "About 15 min (exchange rules)", pro: "About 15 min (exchange rules)" },
];

export function trialEndDate(start = new Date()): Date {
  return new Date(start.getTime() + TRIAL_DAYS * 86400000);
}

export function chargeLine(interval: Interval, start = new Date()): string {
  const date = trialEndDate(start).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  return `$0 today. On ${date} you'll be charged $${PRICE[interval]}${interval === "year" ? " for the year" : " for the month"}, then every ${interval} until you cancel.`;
}
