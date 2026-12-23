// tradehax-quote: live quotes with pre-market and after-hours prices for tradehaxai.tech.
// GET /v1/quote?symbols=AAPL,SPY  ->  { asOf, session, quotes: { AAPL: Quote } }
// Sources (precedence order):
//   1. Schwab Market Data API (Bearer token from SCHWAB_ACCESS_TOKEN secret) — primary for signals
//   2. Yahoo chart API with pre/post bars (fallback, matching production).
// Crypto uses Polygon when authorized, then Coinbase. Nasdaq normalization remains available for tests.
// Each symbol is cached ~20 s at the edge. CORS is limited to the site. Symbols are limited to the
// covered universe so this cannot be used as an open proxy.

export const UNIVERSE = [
  "SPY", "QQQ", "IWM", "DIA", "XLK", "XLF", "XLE", "XLV", "XLY", "XLI", "XLB", "XLU", "XLRE", "XLC", "GLD", "TLT", "HYG", "SMH",
  "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "BRKB",
  "JPM", "V", "UNH", "XOM", "LLY", "MA", "COST", "HD", "PG", "JNJ",
  "BAC", "AMD", "NFLX", "CRM", "ORCL", "KO", "WMT", "CVX", "MRK", "ABBV", "PLTR", "COIN", "MSTR", "BA",
];
export const CRYPTO = ["BTC","ETH","SOL","XRP","DOGE","ADA","AVAX","LINK","DOT","LTC","BCH","UNI","AAVE","ATOM","NEAR","APT","ARB","OP","SUI","PEPE"];
const CRYPTO_PRODUCT = { BTC:"BTC-USD", ETH:"ETH-USD", SOL:"SOL-USD", XRP:"XRP-USD", DOGE:"DOGE-USD", ADA:"ADA-USD", AVAX:"AVAX-USD", LINK:"LINK-USD", DOT:"DOT-USD", LTC:"LTC-USD", BCH:"BCH-USD", UNI:"UNI-USD", AAVE:"AAVE-USD", ATOM:"ATOM-USD", NEAR:"NEAR-USD", APT:"APT-USD", ARB:"ARB-USD", OP:"OP-USD", SUI:"SUI-USD", PEPE:"PEPE-USD" };
const CRYPTO_POLYGON = { BTC:"X:BTCUSD", ETH:"X:ETHUSD", SOL:"X:SOLUSD", XRP:"X:XRPUSD", DOGE:"X:DOGEUSD", ADA:"X:ADAUSD", AVAX:"X:AVAXUSD", LINK:"X:LINKUSD", DOT:"X:DOTUSD", LTC:"X:LTCUSD", BCH:"X:BCHUSD", UNI:"X:UNIUSD", AAVE:"X:AAVEUSD", ATOM:"X:ATOMUSD", NEAR:"X:NEARUSD", APT:"X:APTUSD", ARB:"X:ARBUSD", OP:"X:OPUSD", SUI:"X:SUIUSD", PEPE:"X:PEPEUSD" };
const ETFS = new Set(UNIVERSE.slice(0, 18));
const ORIGINS = new Set(["https://tradehaxai.tech", "https://www.tradehaxai.tech"]);
const TTL = 15;
const CRYPTO_TTL = 8;
const MAX_CRYPTO = 8; // Worst case five subrequests per symbol; keep headroom for rate limiting.
const SCHWAB = "https://api.schwabapi.com/marketdata/v1";
const CHAIN_API = "https://tradehax-intel-worker-bf2f623ce81a.herokuapp.com";
const NY_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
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
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": status >= 400 || maxAge === 0 ? "no-store" : `public, max-age=${maxAge}`, ...cors(origin) },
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
  const cleaned = String(value).replace(/[$,%+\s]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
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
    mark: num(q.mark), high: num(q.highPrice), low: num(q.lowPrice), open: num(q.openPrice),
    ext: null,
    live: data.realtime === true, realtime: data.realtime === true,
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

export async function fromNasdaq(symbol) {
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
    marketStatus: yahooMarketStatus(meta, new Date()),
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

export function yahooMarketStatus(meta, now) {
  const period = meta?.currentTradingPeriod;
  const currentDay = NY_DAY.format(now);
  const valid = p => Number.isFinite(p?.start) && Number.isFinite(p?.end) && p.start < p.end &&
    NY_DAY.format(new Date(p.start * 1000)) === currentDay;
  if (!valid(period?.regular)) return "closed"; // no verified session for today
  const inside = p => valid(p) && now.getTime() / 1000 >= p.start && now.getTime() / 1000 < p.end;
  return inside(period.regular) ? "regular" : inside(period.pre) ? "pre" : inside(period.post) ? "post" : "closed";
}

/** Session by the clock, except a weekday the exchange reports closed (a holiday) is closed. */
export function marketSession(now, quotes) {
  const clock = sessionAt(now);
  const reported = quotes.filter(q => !q.stale).map((q) => q.marketStatus).filter(Boolean);
  if (clock === "closed" || !reported.length || reported.every(s => s === "closed")) return "closed";
  return reported.includes(clock) ? clock : "closed";
}

async function quoteFor(symbol, ctx, token) {
  const cache = caches.default;
  const key = new Request(`https://quote.cache/v8/${symbol}`); // bumped cache key for Schwab primary
  const hit = await cache.match(key);
  if (hit) return hit.json();
  let quote = null;
  const errors = [];
  // Schwab first (takes precedence), then Nasdaq, then Yahoo
  const sources = [];
  if (token) sources.push((s) => fromSchwab(s, token));
  sources.push(fromYahoo);
  for (const source of sources) {
    try {
      quote = await source(symbol);
      break;
    } catch (error) {
      errors.push(safeUpstreamError(error));
    }
  }
  const lastGood = new Request(`https://quote.cache/last/${symbol}`);
  if (!quote) {
    // All sources failed: serve the last good quote (up to 15 min old), flagged stale.
    const old = await cache.match(lastGood);
    if (old) return { ...(await old.json()), stale: true, live: false, realtime: false, error: undefined };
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

// ---- Crypto ----
async function fromCoinbase(symbol){
  const product = CRYPTO_PRODUCT[symbol];
  if(!product) throw new Error("unsupported crypto");
  const r = await fetch("https://api.exchange.coinbase.com/products/"+product+"/ticker",{headers:{Accept:"application/json","User-Agent":UA},signal:AbortSignal.timeout(4000)});
  if(!r.ok) throw new Error("coinbase "+r.status);
  const t = await r.json();
  const price = num(t.price);
  if(price==null) throw new Error("coinbase no price");
  // 24h stats for change
  let change=null, changePct=null, high=null, low=null, open=null, volume=num(t.volume);
  try{
    const s = await fetch("https://api.exchange.coinbase.com/products/"+product+"/stats",{headers:{Accept:"application/json","User-Agent":UA},signal:AbortSignal.timeout(3000)});
    if(s.ok){
      const st = await s.json();
      open = num(st.open); high = num(st.high); low = num(st.low); volume = num(st.volume) ?? volume;
      if(open!=null && open>0){ change = round(price-open); changePct = round((price/open-1)*100,3); }
    }
  }catch{}
  return {
    symbol, asset:"crypto", source:"Coinbase", marketStatus:"regular",
    regularClose: price, regularCloseTime: t.time || new Date().toISOString(),
    regularChange: change, regularChangePct: changePct, prevClose: open,
    bid: num(t.bid), ask: num(t.ask), volume, mark: price, high, low, open,
    ext: null, live: true, realtime: true, product,
  };
}
export function polygonTimestamp(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  const ms = n >= 1e17 ? n / 1e6 : n >= 1e14 ? n / 1000 : n >= 1e11 ? n : n * 1000;
  const date = new Date(ms);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
async function fromPolygonCrypto(symbol, apiKey){
  if(!apiKey) throw new Error("polygon no key");
  const ticker = CRYPTO_POLYGON[symbol];
  if(!ticker) throw new Error("unsupported crypto");
  const url = "https://api.polygon.io/v2/snapshot/locale/global/markets/crypto/tickers/"+encodeURIComponent(ticker)+"?apiKey="+encodeURIComponent(apiKey);
  const r = await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(5000)});
  if(!r.ok) throw new Error("polygon "+r.status);
  const body = await r.json();
  const t = body?.ticker;
  if(!t) throw new Error("polygon empty");
  const day = t.day || {};
  const prev = t.prevDay || {};
  const last = t.lastTrade || {};
  const price = num(last.p ?? day.c ?? t.fmv);
  if(price==null) throw new Error("polygon no price");
  const prevClose = num(prev.c);
  const change = prevClose!=null ? round(price-prevClose) : num(day.c)!=null && prevClose!=null ? round(num(day.c)-prevClose) : null;
  const changePct = prevClose ? round((price/prevClose-1)*100,3) : null;
  return {
    symbol, asset:"crypto", source:"Polygon", marketStatus:"regular",
    regularClose: price, regularCloseTime: polygonTimestamp(last.t ?? t.updated),
    regularChange: change, regularChangePct: changePct, prevClose,
    bid: num(t.lastQuote?.bp), ask: num(t.lastQuote?.ap),
    volume: num(day.v), mark: price, high: num(day.h), low: num(day.l), open: num(day.o),
    ext: null, live: false, realtime: false, polygonTicker: ticker,
  };
}
async function cryptoQuoteFor(symbol, ctx, polygonKey){
  const cache = caches.default;
  const key = new Request("https://quote.cache/crypto/v2/"+symbol);
  const hit = await cache.match(key);
  const previous = hit ? await hit.json() : null;
  if(previous && Date.now() - Date.parse(previous.fetchedAt) < CRYPTO_TTL * 1000) return previous;
  let quote = null; const errors = [];
  if(polygonKey){
    try{ quote = await fromPolygonCrypto(symbol, polygonKey); }catch(e){ errors.push(safeUpstreamError(e)); }
  }
  if(!quote){
    try{ quote = await fromCoinbase(symbol); }catch(e){ errors.push(safeUpstreamError(e)); }
  }
  if(!quote){
    if(previous) return { ...previous, stale: true, live: false, realtime: false };
    return { symbol, asset:"crypto", error: errors.join("; ") };
  }
  const out = { ...quote, fetchedAt: new Date().toISOString() };
  const body = JSON.stringify(out);
  ctx.waitUntil(cache.put(key, new Response(body, { headers: { "Cache-Control": "public, max-age=120" } })).catch(() => {}));
  return out;
}


function safeUpstreamError(error) {
  const message = String(error?.message ?? "");
  return /^(schwab|polygon|yahoo|coinbase|nasdaq|chain) (?:[0-9]{3}|no [a-z ]+|empty|unsupported)$/.test(message)
    ? message : "upstream unavailable";
}

class ProviderError extends Error {
  constructor(source, status) { super(source + " " + status); this.status = status; this.source = source; }
}
async function schwabGet(path, token, timeout = 6000) {
  if (!token) throw new ProviderError("schwab", 503);
  const response = await fetch(SCHWAB + path, { headers: { Accept: "application/json", Authorization: "Bearer " + token }, signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new ProviderError("schwab", response.status);
  return response.json();
}
async function yahooSession(now = new Date()) {
  const r=await fetch("https://query1.finance.yahoo.com/v8/finance/chart/SPY?interval=1d&range=1d",{headers:{"User-Agent":UA,Accept:"application/json"},signal:AbortSignal.timeout(4000)});
  if(!r.ok)throw new Error("yahoo "+r.status);
  const period=(await r.json())?.chart?.result?.[0]?.meta?.currentTradingPeriod;
  const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});
  const date=fmt.format(now);
  const validate=(value)=>Number.isFinite(value?.start)&&Number.isFinite(value?.end)&&value.start<value.end&&fmt.format(new Date(value.start*1000))===date;
  // A vendor period for yesterday or tomorrow is not evidence that the market is open today.
  if(!validate(period?.regular))throw new Error("session unavailable");
  const sec=now.getTime()/1000;
  const inside=p=>validate(p)&&sec>=p.start&&sec<p.end;
  const range=p=>validate(p)?[{start:new Date(p.start*1000).toISOString(),end:new Date(p.end*1000).toISOString()}]:[];
  const clockSession=inside(period.regular)?"regular":inside(period.pre)?"pre":inside(period.post)?"post":"closed";
  return {source:"Yahoo trading periods",estimated:true,date,isOpen:inside(period.regular),marketType:"EQUITY",sessionHours:{preMarket:range(period.pre),regularMarket:range(period.regular),postMarket:range(period.post)},clockSession,asOf:now.toISOString()};
}
function schwabUnavailable(error, origin) {
  const unauthorized = error?.status === 401 || error?.status === 403 || error?.status === 503;
  return json({ error: unauthorized ? "schwab_authorization_unavailable" : "upstream_unavailable", source: "Schwab", retryable: !unauthorized }, unauthorized ? 503 : 502, origin, 0);
}
const querySymbol = (raw) => String(raw || "").trim().toUpperCase().replace("BRK.B", "BRKB");
const dateKey = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
function chainParams(params) {
  const fromDate = params.get("fromDate") || undefined, toDate = params.get("toDate") || undefined;
  const contractType = (params.get("contractType") || "ALL").toUpperCase();
  const strikeCount = Number(params.get("strikeCount") || 8);
  const range = (params.get("range") || "NTM").toUpperCase();
  if (fromDate && !dateKey(fromDate) || toDate && !dateKey(toDate) || fromDate && toDate && fromDate > toDate ||
      !["ALL","CALL","PUT"].includes(contractType) || !Number.isInteger(strikeCount) || strikeCount < 1 || strikeCount > 50 ||
      !["ALL","NTM","ITM","OTM","SAK","SBK","SNK"].includes(range)) return null;
  return {fromDate,toDate,contractType,strikeCount,range};
}
async function delayedSnapshot(symbol) {
  const res = await fetch(CHAIN_API + "/v1/chain/" + encodeURIComponent(symbol), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000), cf: { cacheTtl: 60, cacheEverything: true } });
  if (!res.ok) throw new ProviderError("chain", res.status);
  // The shared chain service limits its result. Also enforce a local contract bound.
  const len = Number(res.headers.get("content-length") || 0);
  if (len > 16_000_000) throw new Error("chain too large");
  const reader = res.body?.getReader();
  if (!reader) throw new Error("chain unavailable");
  const decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16_000_000) { await reader.cancel(); throw new Error("chain too large"); }
      text += decoder.decode(value,{stream:true});
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  const { snapshot } = JSON.parse(text);
  if (!snapshot || !Array.isArray(snapshot.contracts) || !snapshot.contracts.length || snapshot.contracts.length > 50000 ||
      querySymbol(snapshot.symbol) !== symbol || !Number.isFinite(snapshot.spot) || snapshot.spot <= 0 ||
      typeof snapshot.asOf !== "string" || !Number.isFinite(Date.parse(snapshot.asOf))) throw new Error("chain unavailable");
  return snapshot;
}
function daysToExpiry(expiry, asOf) {
  return Math.round((Date.parse(expiry) - Date.parse(NY_DAY.format(new Date(asOf)))) / 86400000);
}
export function delayedExpirations(snapshot, symbol) {
  const expirations = [...new Set(snapshot.contracts.map(c=>c.expiry))].filter(dateKey).sort().map(date=>({date,dte:daysToExpiry(date,snapshot.asOf),type:null,settlement:null,standard:null,roots:null})).filter(e=>e.dte>=0);
  return {source:snapshot.source||"Delayed options",delay:snapshot.delay||"delayed",delayed:true,symbol,count:expirations.length,expirations,asOf:snapshot.asOf};
}
export function delayedChain(snapshot, symbol, params) {
  // Do not silently interpret unsupported Schwab strike-selection modes.
  if (!["NTM","ITM","OTM"].includes(params.range)) return null;
  const expiryDtes = new Map(delayedExpirations(snapshot,symbol).expirations.map(e=>[e.date,e.dte]));
  const side = (right) => {
    if (params.contractType !== "ALL" && params.contractType.toLowerCase() !== right) return [];
    const byExpiry = new Map();
    for (const c of snapshot.contracts) {
      if (c.right !== right || !expiryDtes.has(c.expiry) || !Number.isFinite(c.strike) || c.strike <= 0 || params.fromDate && c.expiry < params.fromDate || params.toDate && c.expiry > params.toDate) continue;
      const itm = right === "call" ? c.strike < snapshot.spot : c.strike > snapshot.spot;
      if (params.range === "ITM" && !itm || params.range === "OTM" && itm) continue;
      if (!byExpiry.has(c.expiry)) byExpiry.set(c.expiry,[]);
      byExpiry.get(c.expiry).push({strike:c.strike,bid:num(c.bid),ask:num(c.ask),last:num(c.last),mark:null,vol:num(c.volume),oi:num(c.openInterest),delta:num(c.delta),gamma:num(c.gamma),theta:num(c.theta),vega:num(c.vega),iv:num(c.iv),inTheMoney:itm,symbol:c.symbol});
    }
    return [...byExpiry.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([expiration,rows])=>({expiration,dte:expiryDtes.get(expiration),contracts:rows.sort((a,b)=>Math.abs(a.strike-snapshot.spot)-Math.abs(b.strike-snapshot.spot)||a.strike-b.strike).slice(0,params.strikeCount).sort((a,b)=>a.strike-b.strike)}));
  };
  return {source:snapshot.source||"Delayed options",delay:snapshot.delay||"delayed",delayed:true,symbol,status:"SUCCESS",strategy:"SINGLE",underlying:{symbol,last:snapshot.spot,mark:null,bid:null,ask:null,change:null,percentChange:null,high:null,low:null,close:null,volume:null},calls:side("call"),puts:side("put"),asOf:snapshot.asOf};
}
export function schwabMarketSession(eq, now) {
  if (eq?.date !== NY_DAY.format(now)) return "closed";
  const inside = name => (eq.sessionHours?.[name] ?? []).some(p=>Date.parse(p.start)<=now.getTime() && now.getTime()<Date.parse(p.end));
  if (inside("regularMarket") && eq.isOpen === true) return "regular";
  if (inside("preMarket")) return "pre";
  if (inside("postMarket")) return "post";
  return "closed";
}
async function sessionHours(token){const body=await schwabGet("/markets/equity",token,5000);const eq=body?.equity?.EQ;if(!eq)throw new Error("no equity hours");const now=new Date();return{source:"Schwab",date:eq.date,isOpen:eq.isOpen===true,marketType:eq.marketType,sessionHours:eq.sessionHours,clockSession:schwabMarketSession(eq,now),asOf:now.toISOString()};}
async function expirationChain(symbol,token){const q=symbol==="BRKB"?"BRK.B":symbol;const body=await schwabGet("/expirationchain?symbol="+encodeURIComponent(q),token,8000);const list=body?.expirationList??[];return{source:"Schwab",symbol:q,count:list.length,expirations:list.map(e=>({date:e.expirationDate,dte:e.daysToExpiration,type:e.expirationType,settlement:e.settlementType,standard:e.standard===true,roots:e.optionRoots})),asOf:new Date().toISOString()};}
async function instrument(symbol,token){const q=symbol==="BRKB"?"BRK.B":symbol;const body=await schwabGet("/instruments?symbol="+encodeURIComponent(q)+"&projection=symbol-search",token,5000);const row=body?.instruments?.[0];if(!row)throw new Error("instrument not found");return{source:"Schwab",...row,asOf:new Date().toISOString()};}
async function optionChain(symbol,token,params){const q=symbol==="BRKB"?"BRK.B":symbol;const search=new URLSearchParams({symbol:q,strategy:"SINGLE",includeUnderlyingQuote:"true"});if(params.fromDate)search.set("fromDate",params.fromDate);if(params.toDate)search.set("toDate",params.toDate);if(params.contractType)search.set("contractType",params.contractType);if(params.strikeCount)search.set("strikeCount",String(params.strikeCount));if(params.range)search.set("range",params.range);const body=await schwabGet("/chains?"+search.toString(),token,12000);const underlying=body?.underlying||{};const callMap=body?.callExpDateMap||{};const putMap=body?.putExpDateMap||{};const summarize=map=>{const out=[];for(const[expKey,strikes]of Object.entries(map)){const parts=expKey.split(":");const date=parts[0];const dte=parts[1];const rows=[];for(const[strike,arr]of Object.entries(strikes)){const c=Array.isArray(arr)?arr[0]:arr;if(!c)continue;rows.push({strike:Number(strike),bid:num(c.bid??c.bidPrice),ask:num(c.ask??c.askPrice),last:num(c.last??c.lastPrice),mark:num(c.mark??c.markPrice),vol:num(c.totalVolume),oi:num(c.openInterest),delta:num(c.delta),gamma:num(c.gamma),theta:num(c.theta),vega:num(c.vega),iv:num(c.volatility)==null?null:num(c.volatility)/100,inTheMoney:(c.inTheMoney??c.isInTheMoney)===true,symbol:c.symbol});}rows.sort((a,b)=>a.strike-b.strike);out.push({expiration:date,dte:dte==null||!Number.isFinite(Number(dte))?null:Number(dte),contracts:rows});}out.sort((a,b)=>(a.dte??999)-(b.dte??999));return out;};return{source:"Schwab",symbol:q,status:body?.status,strategy:body?.strategy,underlying:{symbol:underlying.symbol||q,last:num(underlying.last),mark:num(underlying.mark),bid:num(underlying.bid),ask:num(underlying.ask),change:num(underlying.change??underlying.markChange),percentChange:num(underlying.percentChange??underlying.markPercentChange),high:num(underlying.highPrice),low:num(underlying.lowPrice),close:num(underlying.close),volume:num(underlying.totalVolume)},calls:summarize(callMap),puts:summarize(putMap),asOf:new Date().toISOString()};}


export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") ?? "";
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "GET") return json({ error: "method" }, 405, origin, 0);
    const token = env.SCHWAB_ACCESS_TOKEN || null;
    const polygonKey = env.POLYGON_API_KEY || null;
    const path = url.pathname;
    const expensive = path.startsWith("/v1/") && path !== "/v1/crypto/universe" || (path === "/health" || path === "/") && url.searchParams.has("probe");
    if (expensive) {
      if (!env.LIMITER) return json({error:"rate_limiter_unavailable"},503,origin,0);
      let allowed;
      try { allowed = (await env.LIMITER.limit({key:request.headers.get("CF-Connecting-IP") || "unknown"})).success; }
      catch { return json({error:"rate_limiter_unavailable"},503,origin,0); }
      if (!allowed) return json({error:"rate_limited"},429,origin,0);
    }
    if (url.pathname === "/health" || url.pathname === "/") {
      const body = { ok: true, session: sessionAt(new Date()), asOf: new Date().toISOString(), schwab: !!token, schwabConfigured: !!token, polygon: !!polygonKey, polygonConfigured: !!polygonKey, crypto: true };
      // ?probe=1 checks upstream sources live (uncached).
      if (url.searchParams.get("probe")) {
        body.sources = {};
        if (token) {
          try {
            const q = await fromSchwab("AAPL", token);
            body.sources.schwab = { ok: true, price: q.ext?.price ?? q.regularClose };
          } catch (error) {
            body.sources.schwab = { ok: false, error: safeUpstreamError(error) };
          }
        } else {
          body.sources.schwab = { ok: false, error: "no token" };
        }
        for (const [name, source] of [["yahoo", fromYahoo], ["coinbase", () => fromCoinbase("BTC")], ...(polygonKey ? [["polygon", () => fromPolygonCrypto("BTC", polygonKey)]] : [])]) {
          try {
            const q = await source("AAPL");
            body.sources[name] = { ok: true, price: q.ext?.price ?? q.regularClose };
          } catch (error) {
            body.sources[name] = { ok: false, error: safeUpstreamError(error) };
          }
        }
      }
      return json(body, 200, origin, 0);
    }
    if (path === "/v1/session") {
      try { if(token) return json(await sessionHours(token),200,origin,30); } catch { /* Try a verified same-day vendor period, not an assumed holiday schedule. */ }
      try { return json(await yahooSession(),200,origin,30); } catch { return json({error:"session_schedule_unavailable"},503,origin,0); }
    }
    if (path === "/v1/instrument") {
      const symbol = querySymbol(url.searchParams.get("symbol"));
      if (!UNIVERSE.includes(symbol)) return json({error:"symbol not in covered universe"},400,origin,0);
      if (!token) return schwabUnavailable(new ProviderError("schwab",503),origin);
      try { return json(await instrument(symbol,token),200,origin,300); } catch(e) { return schwabUnavailable(e,origin); }
    }
    if (path === "/v1/expirations" || path === "/v1/chain") {
      const symbol = querySymbol(url.searchParams.get("symbol"));
      if (!UNIVERSE.includes(symbol)) return json({error:"symbol not in covered universe"},400,origin,0);
      const params = chainParams(url.searchParams);
      if (!params) return json({error:"invalid option-chain parameters"},400,origin,0);
      const cacheKey = new Request("https://quote.cache/options/v1/" + symbol + "/" + (path === "/v1/expirations" ? "expirations" : encodeURIComponent(JSON.stringify(params))));
      const hit = await caches.default.match(cacheKey).catch(()=>null);
      if (hit) return json(await hit.json(),200,origin,30);
      const respond = result => {
        ctx.waitUntil(caches.default.put(cacheKey,new Response(JSON.stringify(result),{headers:{"Cache-Control":"public, max-age=30"}})).catch(()=>{}));
        return json(result,200,origin,30);
      };
      if (token) {
        try { return respond(path === "/v1/expirations" ? await expirationChain(symbol,token) : await optionChain(symbol,token,params)); } catch { /* Delayed fallback preserves source and observation time. */ }
      }
      try {
        const snapshot = await delayedSnapshot(symbol);
        const result = path === "/v1/expirations" ? delayedExpirations(snapshot,symbol) : delayedChain(snapshot,symbol,params);
        if (result) return respond(result);
        return json({error:"range not supported by delayed source",source:snapshot.source},400,origin,0);
      } catch { return json({error:"option_chain_unavailable",source:"Schwab or delayed chain"},503,origin,0); }
    }
    if (path === "/v1/crypto/universe") return json({source:"TradeHax",symbols:CRYPTO,products:CRYPTO_PRODUCT,polygon:CRYPTO_POLYGON,asOf:new Date().toISOString()},200,origin,300);
    if (path === "/v1/crypto" || path === "/v1/crypto/quote") {
      const raw = (url.searchParams.get("symbols") || url.searchParams.get("symbol") || "BTC,ETH").toUpperCase();
      const wanted = [...new Set(raw.split(",").map(s=>s.trim().replace(/USDT$|USD$/,"")).filter(s=>CRYPTO.includes(s)))].slice(0,MAX_CRYPTO);
      if (!wanted.length) return json({error:"symbols must be covered crypto",covered:CRYPTO},400,origin,0);
      const getQuote = (symbol,key) => cryptoQuoteFor(symbol,ctx,key).catch(()=>({symbol,asset:"crypto",error:"upstream unavailable"}));
      const results = await Promise.all(wanted.map(symbol=>getQuote(symbol,polygonKey)));
      const sources = [...new Set(results.map(q=>q.source).filter(Boolean))].sort();
      return json({asOf:new Date().toISOString(),session:"regular",asset:"crypto",source:sources.join("|") || "unavailable",quotes:Object.fromEntries(results.map(q=>[q.symbol,q]))},200,origin,CRYPTO_TTL);
    }
    if (url.pathname !== "/v1/quote") return json({ error: "not found" }, 404, origin, 60);
    const wanted = [...new Set((url.searchParams.get("symbols") ?? "").toUpperCase().split(",").map((s) => s.trim().replace("BRK.B", "BRKB")).filter((s) => UNIVERSE.includes(s)))].slice(0, MAX_SYMBOLS);
    if (!wanted.length) return json({ error: "symbols must be covered tickers" }, 400, origin, 60);
    const now = new Date();
    const getQuote = (symbol, accessToken) => quoteFor(symbol,ctx,accessToken).catch(error=>({symbol,error:safeUpstreamError(error)}));
    const results = await Promise.all(wanted.map(symbol=>getQuote(symbol,token)));
    const quotes = {};
    for (const quote of results) quotes[quote.symbol] = quote;
    return json({ asOf: now.toISOString(), session: marketSession(now, results), quotes }, 200, origin);
  },
};
