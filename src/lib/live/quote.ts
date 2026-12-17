/**
 * Live quotes with pre-market and after-hours prices, from the tradehax-quote Worker
 * (worker-quote/). Schwab is primary when SCHWAB_ACCESS_TOKEN is set on the Worker;
 * Nasdaq/Yahoo are fallbacks. The browser only talks to this Worker.
 * Set NEXT_PUBLIC_QUOTE_URL=off to fall back to the static data-run prices everywhere.
 */
export const QUOTE_URL = (process.env.NEXT_PUBLIC_QUOTE_URL ?? "https://tradehax-quote.mike-flaherty.workers.dev").replace(/\/+$/, "");
export const QUOTE_POLL_MS = 30_000;
/** Symbols per Worker request (the Worker caps it to stay under the Cloudflare subrequest limit). */
export const QUOTE_BATCH = 8;

export type Session = "pre" | "regular" | "post" | "closed";

export interface LiveQuote {
  symbol: string;
  source: string;
  marketStatus: Session | null;
  /** Live last trade during regular hours, otherwise the official close of the last regular session. */
  regularClose: number;
  regularCloseTime: string | null;
  regularChange: number | null;
  regularChangePct: number | null;
  prevClose: number | null;
  bid?: number | null;
  ask?: number | null;
  mark?: number | null;
  volume?: number | null;
  high?: number | null;
  low?: number | null;
  open?: number | null;
  /** Latest pre-market or after-hours trade, with its change vs the regular close. */
  ext: { price: number; time: string | null; change: number | null; changePct: number | null } | null;
  fetchedAt: string;
  live?: boolean;
  realtime?: boolean;
  /** Both sources failed and this is the last good quote (up to 15 min old). */
  stale?: boolean;
  error?: string;
}

export interface QuoteResponse {
  asOf: string;
  session: Session;
  quotes: Record<string, LiveQuote>;
}

export interface SessionResponse {
  source: string;
  date: string;
  isOpen: boolean;
  marketType: string;
  sessionHours: {
    preMarket?: { start: string; end: string }[];
    regularMarket?: { start: string; end: string }[];
    postMarket?: { start: string; end: string }[];
  };
  clockSession: Session;
  asOf: string;
}

export const SESSION_LABEL: Record<Session, string> = {
  pre: "Pre-market",
  regular: "Market open",
  post: "After-hours",
  closed: "Market closed",
};

export interface QuoteView {
  price: number;
  change: number | null;
  changePct: number | null;
  /** "Pre-market", "After-hours", "Market open" or "At close". */
  label: string;
  session: Session;
  time: string | null;
  /** The regular-session close shown next to an extended-hours price. */
  close: { price: number; changePct: number | null; time: string | null } | null;
  /** An after-hours trade shown next to the close once the market is fully closed. */
  extNote: { label: string; price: number; changePct: number | null; time: string | null } | null;
}

/** Which price is the headline, and what sits next to it, for a quote in a given session. */
export function quoteView(quote: LiveQuote, session: Session): QuoteView | null {
  if (!quote || quote.error || !Number.isFinite(quote.regularClose)) return null;
  const close = { price: quote.regularClose, changePct: quote.regularChangePct, time: quote.regularCloseTime };
  const ext = quote.ext;
  if ((session === "pre" || session === "post") && ext) {
    return { price: ext.price, change: ext.change, changePct: ext.changePct, label: SESSION_LABEL[session], session, time: ext.time, close, extNote: null };
  }
  if (session === "regular" && !ext) {
    return { price: quote.regularClose, change: quote.regularChange, changePct: quote.regularChangePct, label: SESSION_LABEL.regular, session, time: quote.regularCloseTime, close: null, extNote: null };
  }
  if (session === "regular" && ext) {
    // The opening bell rang but the source still reports pre-market for this name: show it as such.
    return { price: ext.price, change: ext.change, changePct: ext.changePct, label: SESSION_LABEL.pre, session: "pre", time: ext.time, close, extNote: null };
  }
  // Closed, or pre/post with no extended trade yet: the last regular close is the headline.
  const extNote = ext && session === "closed" ? { label: "After-hours", price: ext.price, changePct: ext.changePct, time: ext.time } : null;
  const label = session === "closed" ? "At close" : `${SESSION_LABEL[session]}: no trades yet · at close`;
  return { price: quote.regularClose, change: quote.regularChange, changePct: quote.regularChangePct, label, session, time: quote.regularCloseTime, close: null, extNote };
}

export function quoteEnabled(): boolean {
  return QUOTE_URL.length > 0 && QUOTE_URL !== "off";
}

/** True when any of the live quotes are coming from Schwab (primary path). */
export function isSchwabLive(quotes: Record<string, LiveQuote> | LiveQuote[]): boolean {
  const list = Array.isArray(quotes) ? quotes : Object.values(quotes);
  return list.some((q) => q && !q.error && String(q.source).toLowerCase() === "schwab");
}

export async function fetchQuotes(symbols: string[], signal?: AbortSignal): Promise<QuoteResponse> {
  const response = await fetch(`${QUOTE_URL}/v1/quote?symbols=${encodeURIComponent(symbols.join(","))}`, { signal });
  if (!response.ok) throw new Error(`quote ${response.status}`);
  return response.json();
}

export async function fetchSession(signal?: AbortSignal): Promise<SessionResponse> {
  const response = await fetch(`${QUOTE_URL}/v1/session`, { signal });
  if (!response.ok) throw new Error(`session ${response.status}`);
  return response.json();
}

export async function fetchExpirations(symbol: string, signal?: AbortSignal) {
  const response = await fetch(`${QUOTE_URL}/v1/expirations?symbol=${encodeURIComponent(symbol)}`, { signal });
  if (!response.ok) throw new Error(`expirations ${response.status}`);
  return response.json();
}

export async function fetchChain(
  symbol: string,
  opts: { fromDate?: string; toDate?: string; contractType?: string; strikeCount?: number; range?: string } = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ symbol });
  if (opts.fromDate) params.set("fromDate", opts.fromDate);
  if (opts.toDate) params.set("toDate", opts.toDate);
  if (opts.contractType) params.set("contractType", opts.contractType);
  if (opts.strikeCount) params.set("strikeCount", String(opts.strikeCount));
  if (opts.range) params.set("range", opts.range);
  const response = await fetch(`${QUOTE_URL}/v1/chain?${params}`, { signal });
  if (!response.ok) throw new Error(`chain ${response.status}`);
  return response.json();
}

/** "9:28 AM ET" (today) or "Nov 30, 4:00 PM ET". */
export function etTime(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = (d: Date) =>
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const sameDay = day(date) === day(now);
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      ...(sameDay ? {} : { month: "short", day: "numeric" }),
      hour: "numeric",
      minute: "2-digit",
    }).format(date) + " ET"
  );
}
