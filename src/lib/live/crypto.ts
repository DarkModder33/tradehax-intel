/**
 * Live crypto quotes from tradehax-quote Worker.
 * Primary: Coinbase Exchange public ticker (no key, ~sub-second).
 * Optional: Polygon when POLYGON_API_KEY is bound on the Worker.
 */
import { QUOTE_URL } from "./quote";

export const CRYPTO_POLL_MS = 8_000;
export const CRYPTO_BATCH = 8;

export const CRYPTO_UNIVERSE = [
  "BTC",
  "ETH",
  "SOL",
  "XRP",
  "DOGE",
  "ADA",
  "AVAX",
  "LINK",
  "DOT",
  "LTC",
  "BCH",
  "UNI",
  "AAVE",
  "ATOM",
  "NEAR",
  "APT",
  "ARB",
  "OP",
  "SUI",
  "PEPE",
] as const;

export type CryptoSymbol = (typeof CRYPTO_UNIVERSE)[number];

export interface CryptoQuote {
  symbol: string;
  asset: "crypto";
  source: string;
  marketStatus: "regular";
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
  product?: string;
  live?: boolean;
  realtime?: boolean;
  fetchedAt: string;
  stale?: boolean;
  error?: string;
}

export interface CryptoResponse {
  asOf: string;
  session: "regular";
  asset: "crypto";
  source: string;
  quotes: Record<string, CryptoQuote>;
}

export function cryptoEnabled(): boolean {
  return QUOTE_URL.length > 0 && QUOTE_URL !== "off";
}

export function isCryptoSymbol(symbol: string): boolean {
  return (CRYPTO_UNIVERSE as readonly string[]).includes(symbol.toUpperCase());
}

export async function fetchCryptoQuotes(symbols: string[], signal?: AbortSignal): Promise<CryptoResponse> {
  const wanted = [...new Set(symbols.map((s) => s.toUpperCase().replace(/USDT$|USD$/, "")).filter(isCryptoSymbol))];
  if (!wanted.length) throw new Error("no covered crypto symbols");
  const response = await fetch(`${QUOTE_URL}/v1/crypto?symbols=${encodeURIComponent(wanted.join(","))}`, { signal });
  if (!response.ok) throw new Error(`crypto ${response.status}`);
  return response.json();
}

export async function fetchCryptoUniverse(signal?: AbortSignal) {
  const response = await fetch(`${QUOTE_URL}/v1/crypto/universe`, { signal });
  if (!response.ok) throw new Error(`crypto universe ${response.status}`);
  return response.json() as Promise<{ symbols: string[]; products: Record<string, string>; asOf: string }>;
}

/** Headline view for desk cards — always "regular" session for 24/7 crypto. */
export function cryptoView(quote: CryptoQuote) {
  if (!quote || quote.error || !Number.isFinite(quote.regularClose)) return null;
  return {
    price: quote.regularClose,
    change: quote.regularChange,
    changePct: quote.regularChangePct,
    label: quote.stale ? `${quote.source} · stale` : quote.realtime === true ? `${quote.source} live` : `${quote.source} · timing unverified`,
    time: quote.regularCloseTime,
    bid: quote.bid ?? null,
    ask: quote.ask ?? null,
    volume: quote.volume ?? null,
    high: quote.high ?? null,
    low: quote.low ?? null,
  };
}
