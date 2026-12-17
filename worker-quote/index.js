// tradehax-quote: live quotes with pre-market and after-hours prices for tradehaxai.tech.
// GET /v1/quote?symbols=AAPL,SPY  ->  { asOf, session, quotes: { AAPL: Quote } }
// Sources (precedence order):
//   1. Schwab Market Data API (Bearer token from SCHWAB_ACCESS_TOKEN secret) — primary for signals
//   2. Nasdaq quote API (real-time Nasdaq last sale, including pre-market and after-hours)
//   3. Yahoo chart API with pre/post bars (fallback)
// Each symbol is cached ~20 s at the edge. CORS is limited to the site. Symbols are limited to the
// covered universe so this cannot be used as an open proxy.

export const UNIVERSE = [
  "SPY", "QQQ", "IWM", "DIA", "XLK", "XLF", "XLE", "XLV", "XLY", "XLI", "XLB", "XLU", "XLRE", "XLC", "GLD", "TLT", "HYG", "SMH",
  "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "BRKB",
  "JPM", "V", "UNH", "XOM", "LLY", "MA", "COST", "HD", "PG", "JNJ",
  "BAC", "AMD", "NFLX", "CRM", "ORCL", "KO", "WMT", "CVX", "MRK", "ABBV", "PLTR", "COIN", "MSTR", "BA",
];
const ETFS = new Set(UNIVERSE.slice(0, 18));
const ORIGINS = new Set(["https://tradehaxai.tech", "https://www.tradehaxai.tech"]);
const TTL = 20;
// Free-plan Workers allow 50 subrequests per request; each symbol uses up to 5 (cache, sources, cache writes).
const MAX_SYMBOLS = 8;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function cors(origin) {
  return ORIGINS.has(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}

function json(body, status, origin, maxAge = TTL) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${maxAge}`, ...cors(origin) },
  });
}

/** Parts of a Date in New York time. */
export function etParts(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return { weekday: parts.weekday, minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
}

/** Session by the clock: pre 04:00-09:30, regular 09:30-16:00, post 16:00-20:00 ET, weekdays. */
export function sessionAt(date) {
  const { weekday, minutes } = etParts(date);
  if (weekday === "Sat" || weekday === "Sun") return "closed";
  if (minutes >= 240 && minutes < 570) return "pre";
  if (minutes >= 570 && minutes < 960) return "regular";
  if (minutes >= 960 && minutes < 1200) return "post";
  return "closed";
}

const num = (value) => {
  if (value == null) return null;
  const n = Number(String(value).replace(/[$,%+\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
/** "Dec 1, 2026 9:28 AM ET" or "Closed at Nov 30, 2026 4:00 PM ET" -> ISO (ET offset from the date's own zone). */
export function parseNasdaqTime(text) {
  const m = /([A-Z][a-z]{2}) (\d{1,2}), (\d{4})(?: (\d{1,2}):(\d{2}) ?(AM|PM))?/.exec(text ?? "");
  if (!m) return null;
  let hour = Number(m[4] ?? 16) % 12;
  if ((m[6] ?? "PM") === "PM") hour += 12;
  const minute = Number(m[5] ?? 0);
  const guess = Date.UTC(Number(m[3]), MONTHS[m[1]], Number(m[2]), hour + 5, minute);
  // EST is UTC-5, EDT UTC-4: check which one New York shows for this instant.
  const shown = etParts(new Date(guess)).minutes;
  const offsetFix = shown === hour * 60 + minute ? 0 : -60;
  return new Date(guess + offsetFix * 60000).toISOString();
}

/** Nasdaq's marketStatus text ("Pre-Market", "Open", "Market Open", "After-Hours", "Closed") -> session. */
export function nasdaqSession(text) {
  const t = String(text ?? "").toLowerCase();
  if (!t) return null;
  if (t.includes("pre")) return "pre";
  if (t.includes("after") || t.includes("post")) return "post";
  if (t.includes("closed")) return "closed";
  if (t.includes("open")) return "regular";
  return null;
}

async function fromSchwab(symbol, token) {
  if (!token) throw new Error("schwab no token");
  const query = symbol === "BRKB" ? "BRK.B" : symbol;
  // Prefer single-symbol endpoint for clarity; multi-symbol also works
  const url = `https://api.schwabapi.com/marketdata/v1/${encodeURIComponent(query)}/quotes?fields=quote,reference`;
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`schwab ${response.status}`);
  const body = await response.json();
  const data = body?.[query] || body?.[symbol] || Object.values(body || {})[0];
  if (!data?.quote) throw new Error("schwab empty");
  return normalizeSchwab(data, symbol);
}

export function normalizeSchwab(data, symbol) {
  const q = data.quote || {};
  const last = num(q.lastPrice ?? q.mark);
  if (last == null) throw new Error("schwab no price");
  const change = num(q.netChange ?? q.markChange);
  const changePct = num(q.netPercentChange ?? q.markPercentChange);
  const prevClose = num(q.closePrice);
  const ask = num(q.askPrice);
  const bid = num(q.bidPrice);
  const tradeTime = q.tradeTime ? new Date(q.tradeTime).toISOString() : null;
  const quoteTime = q.quoteTime ? new Date(q.quoteTime).toISOString() : null;
  // Schwab securityStatus: Normal, Closed, etc.
  let marketStatus = null;
  const status = String(q.securityStatus || "").toLowerCase();
  if (status.includes("closed")) marketStatus = "closed";
  else if (status.includes("pre") || status.includes("early")) marketStatus = "pre";
  else if (status.includes("post") || status.includes("after")) marketStatus = "post";
  else if (status.includes("normal") || status.includes("open") || status === "") marketStatus = sessionAt(new Date());

  // Prefer last over mark when available; treat extended as present when postMarketChange is non-zero or outside regular
  const postChange = num(q.postMarketChange);
  const hasExt = postChange != null && postChange !== 0;
  const regularClose = hasExt && prevClose != null ? prevClose : last;
  const out = {
    source: "Schwab",
    marketStatus,
    regularClose,
    regularCloseTime: tradeTime || quoteTime,
    regularChange: change,
    regularChangePct: changePct,
    prevClose,
    bid,
    ask,
    volume: num(q.totalVolume),
    ext: null,
    live: true,
  };
  if (hasExt) {
    out.ext = {
      price: last,
      time: quoteTime || tradeTime,
      change: postChange,
      changePct: num(q.postMarketPercentChange),
    };
  }
  return out;
}

async function fromNasdaq(symbol) {
  const query = symbol === "BRKB" ? "BRK.B" : symbol;
  const url = `https://api.nasdaq.com/api/quote/${encodeURIComponent(query)}/info?assetclass=${ETFS.has(symbol) ? "etf" : "stocks"}`;
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9", Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" }, signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`nasdaq ${response.status}`);
  const body = await response.json();
  const data = body?.data;
  if (!data?.primaryData) throw new Error("nasdaq empty");
  const primary = data.primaryData;
  const secondary = data.secondaryData;
  const session = nasdaqSession(data.marketStatus);
  return normalizeNasdaq(primary, secondary, session);
}

/**
 * Outside regular hours Nasdaq puts the extended-hours trade in primaryData and the prior regular
 * session in secondaryData. Its lastSalePrice there is the Nasdaq-venue last at 4:00 PM, which can
 * differ from the official close, so the official close is taken as last - netChange.
 */
export function normalizeNasdaq(primary, secondary, session) {
  const last = num(primary.lastSalePrice);
  if (last == null) throw new Error("nasdaq no price");
  const lastTime = parseNasdaqTime(primary.lastTradeTimestamp);
  const change = num(primary.netChange);
  const changePct = num(primary.percentageChange);
  const secLast = num(secondary?.lastSalePrice);
  if (secLast != null && /closed/i.test(secondary?.lastTradeTimestamp ?? "")) {
    const secChange = num(secondary.netChange);
    const officialClose = change != null ? round(last - change) : secLast;
    const prevClose = secChange != null ? round(secLast - secChange) : null;
    return {
      source: "Nasdaq",
      marketStatus: session,
      regularClose: officialClose,
      regularCloseTime: parseNasdaqTime(secondary.lastTradeTimestamp),
      regularChange: prevClose != null ? round(officialClose - prevClose) : null,
      regularChangePct: prevClose ? round((officialClose / prevClose - 1) * 100, 3) : null,
      prevClose,
      ext: { price: last, time: lastTime, change, changePct },
    };
  }
  return {
    source: "Nasdaq",
    marketStatus: session,
    regularClose: last,
    regularCloseTime: lastTime,
    regularChange: change,
    regularChangePct: changePct,
    prevClose: change != null ? round(last - change) : null,
    ext: null,
    live: !/closed/i.test(primary.lastTradeTimestamp ?? ""),
  };
}

const round = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

async function fromYahoo(symbol) {
  const query = symbol === "BRKB" ? "BRK-B" : symbol;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(query)}?interval=1m&range=1d&includePrePost=true`;
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`yahoo ${response.status}`);
  const result = (await response.json())?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta?.regularMarketPrice) throw new Error("yahoo empty");
  const times = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  let lastIdx = -1;
  for (let i = closes.length - 1; i >= 0; i--) if (closes[i] != null) { lastIdx = i; break; }
  const regular = meta.currentTradingPeriod?.regular;
  const regularTime = meta.regularMarketTime;
  const prevClose = meta.previousClose ?? meta.chartPreviousClose ?? null;
  const regularClose = meta.regularMarketPrice;
  const base = {
    source: "Yahoo",
    marketStatus: null,
    regularClose,
    regularCloseTime: regularTime ? new Date(regularTime * 1000).toISOString() : null,
    regularChange: prevClose != null ? round(regularClose - prevClose) : null,
    regularChangePct: prevClose ? round((regularClose / prevClose - 1) * 100, 3) : null,
    prevClose,
    ext: null,
  };
  if (lastIdx >= 0 && regular) {
    const t = times[lastIdx];
    const outside = t < regular.start || t >= regular.end;
    if (outside && t > (regularTime ?? 0)) {
      const price = round(closes[lastIdx]);
      base.ext = { price, time: new Date(t * 1000).toISOString(), change: round(price - regularClose), changePct: round((price / regularClose - 1) * 100, 3) };
    }
  }
  return base;
}

/** Session by the clock, except a weekday the exchange reports closed (a holiday) is closed. */
export function marketSession(now, quotes) {
  const clock = sessionAt(now);
  const reported = quotes.map((q) => q.marketStatus).filter(Boolean);
  if (clock !== "closed" && reported.length && reported.every((s) => s === "closed")) return "closed";
  return clock;
}

async function quoteFor(symbol, ctx, token) {
  const cache = caches.default;
  const key = new Request(`https://quote.cache/v3/${symbol}`); // bumped cache key for Schwab primary
  const hit = await cache.match(key);
  if (hit) return hit.json();
  let quote = null;
  const errors = [];
  // Schwab first (takes precedence), then Nasdaq, then Yahoo
  const sources = [];
  if (token) sources.push((s) => fromSchwab(s, token));
  sources.push(fromNasdaq, fromYahoo);
  for (const source of sources) {
    try {
      quote = await source(symbol);
      break;
    } catch (error) {
      errors.push(String(error?.message ?? error));
    }
  }
  const lastGood = new Request(`https://quote.cache/last/${symbol}`);
  if (!quote) {
    // All sources failed: serve the last good quote (up to 15 min old), flagged stale.
    const old = await cache.match(lastGood);
    if (old) return { ...(await old.json()), stale: true, error: undefined };
    return { symbol, error: errors.join("; ") };
  }
  const out = { symbol, ...quote, fetchedAt: new Date().toISOString() };
  const body = JSON.stringify(out);
  ctx.waitUntil(Promise.all([
    cache.put(key, new Response(body, { headers: { "Cache-Control": `public, max-age=${TTL}` } })),
    cache.put(lastGood, new Response(body, { headers: { "Cache-Control": "public, max-age=900" } })),
  ]));
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") ?? "";
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "GET") return json({ error: "method" }, 405, origin, 0);
    const token = env.SCHWAB_ACCESS_TOKEN || null;
    if (url.pathname === "/health" || url.pathname === "/") {
      const body = { ok: true, session: sessionAt(new Date()), asOf: new Date().toISOString(), schwab: !!token };
      // ?probe=1 checks upstream sources live (uncached).
      if (url.searchParams.get("probe")) {
        body.sources = {};
        if (token) {
          try {
            const q = await fromSchwab("AAPL", token);
            body.sources.schwab = { ok: true, price: q.ext?.price ?? q.regularClose };
          } catch (error) {
            body.sources.schwab = { ok: false, error: String(error?.message ?? error) };
          }
        } else {
          body.sources.schwab = { ok: false, error: "no token" };
        }
        for (const [name, source] of [["nasdaq", fromNasdaq], ["yahoo", fromYahoo]]) {
          try {
            const q = await source("AAPL");
            body.sources[name] = { ok: true, price: q.ext?.price ?? q.regularClose };
          } catch (error) {
            body.sources[name] = { ok: false, error: String(error?.message ?? error) };
          }
        }
      }
      return json(body, 200, origin, 0);
    }
    if (url.pathname !== "/v1/quote") return json({ error: "not found" }, 404, origin, 60);
    const wanted = [...new Set((url.searchParams.get("symbols") ?? "").toUpperCase().split(",").map((s) => s.trim().replace("BRK.B", "BRKB")).filter((s) => UNIVERSE.includes(s)))].slice(0, MAX_SYMBOLS);
    if (!wanted.length) return json({ error: "symbols must be covered tickers" }, 400, origin, 60);
    const now = new Date();
    const results = await Promise.all(wanted.map((symbol) => quoteFor(symbol, ctx, token).catch((error) => ({ symbol, error: String(error?.message ?? error) }))));
    const quotes = {};
    for (const quote of results) quotes[quote.symbol] = quote;
    return json({ asOf: now.toISOString(), session: marketSession(now, results), quotes }, 200, origin);
  },
};
