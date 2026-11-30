/**
 * Smart Money Score: a 0-100 checklist score for options sweeps and blocks. Every point comes
 * from a visible rule over fields on the print. It ranks prints; it does not predict returns.
 * Self-contained (no path aliases) so scripts can import it with --experimental-strip-types.
 */
import type { Alert, FlowFields } from "./feed";

export const SMART_MONEY_RULES = [
  { key: "side", label: "Aggressive side", points: 25, rule: "Filled at the ask (buyer paid up) or at the bid (seller hit it). Mid-market fills score 0." },
  { key: "premium", label: "Large premium", points: 20, rule: "$1M or more scores 20; $500K-$1M scores 10." },
  { key: "expiry", label: "Near expiration", points: 15, rule: "14 days or fewer scores 15; 15-30 days scores 8." },
  { key: "size", label: "Above-average size", points: 15, rule: "Premium at least 2x the median print for that ticker in the 7-day feed scores 15; above the median scores 8. Needs 5 prints." },
  { key: "repeat", label: "Repeat flow", points: 15, rule: "Two or more other prints in the same ticker, same call/put and same direction within 24 hours." },
  { key: "sweep", label: "Sweep", points: 10, rule: "Routed across exchanges to fill fast, a sign of urgency." },
] as const;

export type SmartKey = (typeof SMART_MONEY_RULES)[number]["key"];

export interface SmartCheck {
  key: SmartKey;
  label: string;
  points: number;
  max: number;
  passed: boolean;
  note: string;
}

export interface SmartScore {
  score: number;
  direction: Alert["sentiment"];
  checks: SmartCheck[];
  dte: number | null;
  repeats: number;
  summary: string;
}

const OCC = /^([A-Z.]{1,6})(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/;

/** Contract fields from the alert, or parsed from the OCC symbol in the id and the detail text. */
export function flowFields(alert: Pick<Alert, "id" | "detail" | "flow">): FlowFields | null {
  if (alert.flow) return alert.flow;
  const occ = String(alert.id ?? "").split("|")[1] ?? "";
  const match = OCC.exec(occ);
  if (!match) return null;
  const [, , yy, mm, dd, cp, strike] = match;
  const detail = String(alert.detail ?? "");
  const size = Number(/×(\d+)/.exec(detail)?.[1] ?? NaN);
  return {
    expiry: `20${yy}-${mm}-${dd}`,
    strike: Number(strike) / 1000,
    right: cp === "C" ? "call" : "put",
    side: /at ask/.test(detail) ? "ASK" : /at bid/.test(detail) ? "BID" : "MID",
    size: Number.isFinite(size) ? size : 0,
  };
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function daysToExpiry(expiry: string, at: string): number | null {
  const end = Date.parse(`${expiry}T21:00:00Z`);
  const start = Date.parse(at);
  if (!Number.isFinite(end) || !Number.isFinite(start)) return null;
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

function moneyText(value: number): string {
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  return `$${Math.round(value / 1e3)}K`;
}

/** Context the score needs from the rest of the feed: per-ticker medians and recent prints. */
export interface FeedContext {
  medians: Map<string, { median: number; count: number }>;
  byTicker: Map<string, Alert[]>;
}

export function feedContext(alerts: Alert[]): FeedContext {
  const groups = new Map<string, Alert[]>();
  for (const alert of alerts) {
    if (alert.type !== "sweep" && alert.type !== "block") continue;
    const list = groups.get(alert.ticker) ?? [];
    list.push(alert);
    groups.set(alert.ticker, list);
  }
  const medians = new Map<string, { median: number; count: number }>();
  for (const [ticker, list] of groups) {
    const amounts = list.map((alert) => alert.amount ?? 0).filter((value) => value > 0);
    const mid = median(amounts);
    if (mid != null) medians.set(ticker, { median: mid, count: amounts.length });
  }
  return { medians, byTicker: groups };
}

export function smartMoneyScore(alert: Alert, context: FeedContext): SmartScore | null {
  if (alert.type !== "sweep" && alert.type !== "block") return null;
  const fields = flowFields(alert);
  const premium = alert.amount ?? 0;
  if (!fields || !(premium > 0)) return null;
  const dte = daysToExpiry(fields.expiry, alert.at);
  const checks: SmartCheck[] = [];
  const add = (key: SmartKey, points: number, note: string) => {
    const rule = SMART_MONEY_RULES.find((item) => item.key === key)!;
    checks.push({ key, label: rule.label, points, max: rule.points, passed: points > 0, note });
  };
  add("side", fields.side === "MID" ? 0 : 25, fields.side === "ASK" ? "Ask-side: the buyer paid the offer" : fields.side === "BID" ? "Bid-side: the seller hit the bid" : "Mid-market: side unclear");
  add("premium", premium >= 1_000_000 ? 20 : premium >= 500_000 ? 10 : 0, `${moneyText(premium)} premium`);
  add("expiry", dte == null ? 0 : dte <= 14 ? 15 : dte <= 30 ? 8 : 0, dte == null ? "Expiry unknown" : `${dte} day${dte === 1 ? "" : "s"} to expiry`);
  const base = context.medians.get(alert.ticker);
  const ratio = base && base.count >= 5 && base.median > 0 ? premium / base.median : null;
  add("size", ratio == null ? 0 : ratio >= 2 ? 15 : ratio > 1 ? 8 : 0, ratio == null ? "Too few prints for a baseline" : `${ratio.toFixed(1)}x the ${alert.ticker} median of ${moneyText(base!.median)}`);
  const at = Date.parse(alert.at);
  const repeats = (context.byTicker.get(alert.ticker) ?? []).filter((other) => {
    if (other.id === alert.id || other.sentiment !== alert.sentiment || alert.sentiment === "Neutral") return false;
    const otherFields = flowFields(other);
    return otherFields?.right === fields.right && Math.abs(Date.parse(other.at) - at) <= 86_400_000;
  }).length;
  add("repeat", repeats >= 2 ? 15 : 0, repeats ? `${repeats} similar print${repeats === 1 ? "" : "s"} within 24 hours` : "No similar prints within 24 hours");
  add("sweep", alert.type === "sweep" ? 10 : 0, alert.type === "sweep" ? "Swept across exchanges" : "Single block, not a sweep");
  const score = checks.reduce((sum, check) => sum + check.points, 0);
  return { score, direction: alert.sentiment, checks, dte, repeats, summary: flowSummary(alert, fields, dte, repeats, premium) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** One templated sentence from the print's own fields. */
export function flowSummary(alert: Alert, fields: FlowFields, dte: number | null, repeats: number, premium: number): string {
  const size = premium >= 5_000_000 ? "Very large" : premium >= 1_000_000 ? "Large" : "Sizable";
  const direction = alert.sentiment === "Bullish" ? "bullish" : alert.sentiment === "Bearish" ? "bearish" : "direction-unclear";
  const [, month, day] = fields.expiry.split("-").map(Number);
  const contract = `${MONTHS[month - 1]} ${day} ${fields.strike}${fields.right === "call" ? "C" : "P"}`;
  const action = fields.side === "ASK" ? "bought at the ask" : fields.side === "BID" ? "sold at the bid" : "traded at mid";
  const when = dte == null ? "" : dte === 0 ? ", expiring today" : dte <= 7 ? `, expiring within ${dte === 1 ? "a day" : `${dte} days`}` : `, ${dte} days out`;
  const repeat = repeats >= 2 ? `, with ${repeats} similar prints in 24 hours` : "";
  return `${size} ${direction} ${fields.right} ${alert.type} in ${alert.ticker}: ${moneyText(premium)} of the ${contract} ${action}${when}${repeat}.`;
}

/** Generic one-liner for non-tape alerts. */
export function alertSummary(alert: Alert): string {
  return `${alert.ticker} ${alert.label.toLowerCase()}: ${alert.value}${alert.detail ? `, ${alert.detail}` : ""}.`;
}
