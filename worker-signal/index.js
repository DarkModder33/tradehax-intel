// tradehax-signal: next-session factor desk for tradehaxai.tech.
// GET /health
// GET /v1/desk?symbol=NVDA
// There is no closed-form market equation. Each request replays a walk-forward
// on delayed daily bars, scores those calls, and retunes four small models.
// The hit rate is that replay. It is not a promise about the next bar.

const UNIVERSE = [
  { symbol: "SPY", name: "S&P 500 ETF" },
  { symbol: "QQQ", name: "Nasdaq 100 ETF" },
  { symbol: "DIA", name: "Dow ETF" },
  { symbol: "IWM", name: "Russell 2000 ETF" },
  { symbol: "AAPL", name: "Apple" },
  { symbol: "MSFT", name: "Microsoft" },
  { symbol: "NVDA", name: "NVIDIA" },
  { symbol: "AMZN", name: "Amazon" },
  { symbol: "GOOGL", name: "Alphabet" },
  { symbol: "META", name: "Meta" },
  { symbol: "TSLA", name: "Tesla" },
  { symbol: "JPM", name: "JPMorgan" },
  { symbol: "XOM", name: "Exxon Mobil" },
  { symbol: "GLD", name: "Gold" },
  { symbol: "TLT", name: "Long Treasuries" },
  { symbol: "UVXY", name: "Volatility 2x" },
];
const SYMBOLS = new Set(UNIVERSE.map((row) => row.symbol));
const NAMES = Object.fromEntries(UNIVERSE.map((row) => [row.symbol, row.name]));
const ORIGINS = new Set(["https://tradehaxai.tech", "https://www.tradehaxai.tech"]);
const KEYS = ["momentum", "reversion", "factor", "residual"];
const UA = "Mozilla/5.0";
const NY_DATE_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

function cors(origin) {
  return ORIGINS.has(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}

function json(body, status, origin, maxAge = 600) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${maxAge}`, ...cors(origin) },
  });
}

function nyDate(sec) {
  return NY_DATE_FORMAT.format(new Date(sec * 1000));
}

function nyToday() {
  return NY_DATE_FORMAT.format(new Date());
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const finite = (n) => (Number.isFinite(n) ? n : 0);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function ols(y, x) {
  const n = Math.min(y.length, x.length);
  if (n < 8) return { alpha: 0, beta: 0, r2: 0 };
  const yy = y.slice(-n);
  const xx = x.slice(-n);
  const mx = mean(xx);
  const my = mean(yy);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xx[i] - mx;
    num += dx * (yy[i] - my);
    den += dx * dx;
  }
  const beta = den === 0 ? 0 : num / den;
  const alpha = my - beta * mx;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const gap = yy[i] - my;
    ssTot += gap * gap;
    const err = yy[i] - (alpha + beta * xx[i]);
    ssRes += err * err;
  }
  return { alpha: finite(alpha), beta: finite(beta), r2: ssTot === 0 ? 0 : clamp(1 - ssRes / ssTot, 0, 1) };
}

function ewmaVol(rets) {
  if (!rets.length) return 0.01;
  const head = rets.slice(0, Math.min(20, rets.length));
  let v = 0;
  const m = mean(head);
  for (const r of head) v += (r - m) ** 2;
  v = head.length > 1 ? v / (head.length - 1) : 1e-4;
  for (const r of rets) v = 0.94 * v + 0.06 * r * r;
  return Math.sqrt(Math.max(v, 1e-8));
}

function rsi(closes) {
  const period = 14;
  if (closes.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d;
    else losses -= d;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function erf(x) {
  const sign = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return sign * y;
}

function logRets(closes) {
  const out = [];
  for (let i = 1; i < closes.length; i++) {
    const a = closes[i - 1];
    const b = closes[i];
    out.push(a > 0 && b > 0 ? Math.log(b / a) : 0);
  }
  return out;
}

async function loadBars(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=6mo`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`tape ${symbol} ${res.status}`);
  const result = (await res.json())?.chart?.result?.[0];
  const times = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0];
  const adj = result?.indicators?.adjclose?.[0]?.adjclose;
  const byDate = new Map();
  for (let i = 0; i < times.length; i++) {
    const close = quote?.close?.[i] ?? adj?.[i];
    if (close == null || !(close > 0)) continue;
    byDate.set(nyDate(times[i]), close);
  }
  const bars = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, close]) => ({ date, close }));
  if (bars.length < 80) throw new Error(`short history ${symbol}`);
  const live = result?.meta?.regularMarketPrice;
  const today = nyToday();
  const last = bars[bars.length - 1];
  const prior = bars.length >= 2 ? bars[bars.length - 2].close : last.close;
  let price = live > 0 ? live : last.close;
  let prevClose = prior;
  if (last.date === today) {
    prevClose = prior;
  } else if (last.close > 0 && price / last.close > 0.5 && price / last.close < 1.5 && Math.abs(price / last.close - 1) > 1e-4) {
    prevClose = last.close;
    bars.push({ date: today, close: price });
  } else {
    price = last.close;
    prevClose = prior;
  }
  return { symbol, bars, price, prevClose };
}

export function featuresAt(book, spyClose, i) {
  if (i < 40) return null;
  const closes = [];
  for (let k = 0; k <= i; k++) closes.push(book.bars[k].close);
  const rets = logRets(closes);
  if (rets.length < 30) return null;
  const alignedRets = [];
  for (let k = 1; k <= i; k++) {
    const priorSpy = spyClose.get(book.bars[k - 1].date);
    const currentSpy = spyClose.get(book.bars[k].date);
    if (priorSpy > 0 && currentSpy > 0) {
      alignedRets.push({
        asset: rets[k - 1],
        index: k,
        market: Math.log(currentSpy / priorSpy),
      });
    }
  }
  const isSpy = book.symbol === "SPY";
  const regression = alignedRets.slice(-60);
  const fit = isSpy
    ? { alpha: 0, beta: 1, r2: 1 }
    : ols(regression.map((row) => row.asset), regression.map((row) => row.market));
  const lastRet = rets[rets.length - 1] ?? 0;
  const lastAligned = alignedRets[alignedRets.length - 1];
  const spyLast = lastAligned?.index === i ? lastAligned.market : null;
  return {
    mom20: rets.slice(-20).reduce((a, b) => a + b, 0),
    rev5: mean(rets.slice(-5)),
    beta: fit.beta,
    r2: fit.r2,
    lastResid: isSpy ? 0 : spyLast == null ? null : lastRet - (fit.alpha + fit.beta * spyLast),
    mktDrift: mean(alignedRets.slice(-5).map((row) => row.market)),
    vol: ewmaVol(rets),
    rsi: rsi(closes),
  };
}

function partsOf(f) {
  return {
    momentum: clamp(0.035 * f.mom20, -0.03, 0.03),
    reversion: clamp(-0.35 * f.rev5, -0.03, 0.03),
    factor: clamp(0.45 * f.beta * f.mktDrift, -0.03, 0.03),
    residual: f.lastResid == null ? null : clamp(-0.2 * f.lastResid, -0.025, 0.025),
  };
}

function combine(parts, weights) {
  let s = 0, total = 0;
  for (const key of KEYS) if (parts[key] != null) { s += weights[key] * parts[key]; total += weights[key]; }
  return total ? finite(s/total) : 0;
}

function updateWeights(weights, loss) {
  const next = { ...weights };
  for (const key of KEYS) next[key] = Math.max(0.08, weights[key] * Math.exp(-1200 * Math.max(0, loss[key])));
  const sum = KEYS.reduce((total, key) => total + next[key], 0);
  for (const key of KEYS) next[key] /= sum;
  return next;
}

function score(pred, realized) {
  if (Math.abs(pred) < 0.001 || Math.abs(realized) < 0.0004) return null;
  return Math.sign(pred) === Math.sign(realized);
}

function addBusinessDays(ymd, n) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  let left = n;
  while (left > 0) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    if (dt.getUTCDay() !== 0 && dt.getUTCDay() !== 6) left -= 1;
  }
  return dt.toISOString().slice(0, 10);
}

export async function buildDesk(symbol) {
  const names = symbol === "SPY" ? ["SPY"] : ["SPY", symbol];
  const books = {};
  await Promise.all(names.map(async (name) => {
    books[name] = await loadBars(name);
  }));
  const spy = books.SPY;
  const spyClose = new Map(spy.bars.map((bar) => [bar.date, bar.close]));
  const dates = spy.bars.map((bar) => bar.date);
  const index = {};
  for (const name of names) index[name] = new Map(books[name].bars.map((bar, i) => [bar.date, i]));
  let weights = { momentum: 0.25, reversion: 0.25, factor: 0.25, residual: 0.25 };
  let hits = 0;
  let misses = 0;
  let flats = 0;
  let errSum = 0;
  let errN = 0;
  const keepFrom = dates.length - 22;
  for (let di = 60; di < dates.length - 1; di++) {
    const date = dates[di];
    const next = dates[di + 1];
    const loss = { momentum: 0, reversion: 0, factor: 0, residual: 0 };
    let count = 0;
    const day = [];
    for (const name of names) {
      const idx = index[name].get(date);
      const nextIdx = index[name].get(next);
      if (idx == null || nextIdx == null) continue;
      const features = featuresAt(books[name], spyClose, idx);
      if (!features || features.lastResid == null) continue;
      const parts = partsOf(features);
      const realized = Math.log(books[name].bars[nextIdx].close / books[name].bars[idx].close);
      for (const key of KEYS) loss[key] += (parts[key] - realized) ** 2;
      count += 1;
      if (di >= keepFrom) day.push({ pred: combine(parts, weights), realized });
    }
    if (count) {
      for (const key of KEYS) loss[key] /= count;
      weights = updateWeights(weights, loss);
    }
    for (const row of day) {
      const hit = score(row.pred, row.realized);
      if (hit === true) hits += 1;
      else if (hit === false) misses += 1;
      else flats += 1;
      errSum += Math.abs(row.pred - row.realized);
      errN += 1;
    }
  }

  const focus = books[symbol];
  const i = focus.bars.length - 1;
  const features = featuresAt(focus, spyClose, i);
  const parts = features ? partsOf(features) : { momentum: 0, reversion: 0, factor: 0, residual: 0 };
  const pred = features ? combine(parts, weights) : 0;
  const sigma = features?.vol ?? 0.01;
  const z = sigma > 1e-8 ? pred / sigma : 0;
  const p = 0.5 * (1 + erf(z / Math.SQRT2));
  const probUp = 0.5 + (p - 0.5) * 0.65;
  const history = focus.bars.slice(-80).map((bar) => ({ date: bar.date, close: Number(bar.close.toFixed(4)) }));
  const lastDate = history[history.length - 1].date;
  const cone = [];
  for (let t = 1; t <= 8; t++) {
    let cum = 0;
    for (let k = 1; k <= t; k++) cum += pred * 0.45 ** (k - 1);
    const band = 1.28155156554 * sigma * Math.sqrt(t);
    cone.push({
      date: addBusinessDays(lastDate, t),
      mid: Number((focus.price * Math.exp(cum)).toFixed(4)),
      lo: Number((focus.price * Math.exp(cum - band)).toFixed(4)),
      hi: Number((focus.price * Math.exp(cum + band)).toFixed(4)),
    });
  }
  const calls = hits + misses;
  return {
    ok: true,
    symbol,
    name: NAMES[symbol],
    price: Number(focus.price.toFixed(4)),
    changePct: Number((focus.prevClose > 0 ? (focus.price / focus.prevClose - 1) * 100 : 0).toFixed(3)),
    asof: lastDate,
    call: Math.abs(pred) < 0.001 ? "flat" : pred > 0 ? "up" : "down",
    forecastPct: Number(((Math.exp(pred) - 1) * 100).toFixed(3)),
    probUp: Number(probUp.toFixed(3)),
    beta: Number((features?.beta ?? (symbol === "SPY" ? 1 : 0)).toFixed(3)),
    r2: Number((features?.r2 ?? 0).toFixed(3)),
    volDaily: Number(sigma.toFixed(5)),
    rsi: Number((features?.rsi ?? 50).toFixed(1)),
    weights: Object.fromEntries(KEYS.map((key) => [key, Number(weights[key].toFixed(4))])),
    record: {
      calls,
      hits,
      misses,
      flats,
      hitRate: calls ? Number((hits / calls).toFixed(3)) : null,
      maeBps: Number(((errN ? errSum / errN : 0) * 10000).toFixed(1)),
    },
    history,
    cone,
    quality: "delayed",
    residualAvailable: features?.lastResid != null,
    disclaimer: "Not investment advice. Delayed bars. The hit rate is this name's replay, not a promise about the next bar.",
    fetchedAt: new Date().toISOString(),
  };
}

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") ?? "";
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "GET") return json({ error: "method" }, 405, origin, 0);
    if (url.pathname === "/" || url.pathname === "/health") {
      return json({ ok: true, service: "tradehax-signal", asOf: new Date().toISOString() }, 200, origin, 0);
    }
    if (url.pathname !== "/v1/desk") return json({ error: "not found" }, 404, origin, 60);
    const symbol = (url.searchParams.get("symbol") ?? "NVDA").toUpperCase();
    if (!SYMBOLS.has(symbol)) return json({ error: "symbol is outside the desk universe" }, 400, origin, 60);
    const key = new Request(`https://signal.cache/v3/${symbol}`);
    let cache;
    try {
      cache = caches.default;
    } catch {
      // Continue without the optional Workers cache.
    }
    let hit;
    try {
      hit = await cache?.match(key);
      if (hit) return json(await hit.json(), 200, origin, 600);
    } catch {
      // Continue without the optional Workers cache.
    }
    try {
      const desk = await buildDesk(symbol);
      const body = JSON.stringify(desk);
      try {
        await cache?.put(key, new Response(body, { headers: { "Cache-Control": "public, max-age=600" } }));
      } catch {
        // caches.default is unavailable outside the Workers runtime
      }
      return json(desk, 200, origin, 600);
    } catch (error) {
      return json({ ok: false, error: String(error?.message ?? error) }, 502, origin, 0);
    }
  },
};
