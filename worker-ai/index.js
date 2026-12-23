// tradehax-ai: the AI analyst behind /terminal/. Free Cloudflare Workers AI, answers only from
// the JSON that tradehaxai.tech publishes. Rate-limited per IP, hard daily cap, CORS locked to
// the site, and a rules-based fallback answer whenever the model is unavailable or capped.

// The first answers each UTC day use the 70B model (about 90 neurons each), the rest the 8B model
// (about 15). 60 × 90 + 240 × 15 ≈ 9,000 of the 10,000 free daily neurons, so the Worker stays at $0.
import { authenticate } from "../worker-api/src/auth.js";
import { FREE_AI_DAILY, PRO_AI_DAILY, utcDay } from "../worker-api/src/entitlements.js";
import { sha256Hex } from "../worker-api/src/session.js";

const MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
const MODEL_LARGE = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const LARGE_CAP = 60;
const ORIGINS = new Set(["https://tradehaxai.tech", "https://www.tradehaxai.tech"]);
const CONTEXT_URL = "https://tradehaxai.tech/data/ai-context.json";
// ~25 neurons per answer, so 300 a day stays well inside the 10,000 free neurons on any plan.
const DAILY_CAP = 300;
const MAX_QUESTION = 600;

function cors(origin) {
  return ORIGINS.has(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origin) } });
}

async function loadContext() {
  const response = await fetch(CONTEXT_URL, { cf: { cacheTtl: 300, cacheEverything: true } });
  if (!response.ok) throw new Error(`context ${response.status}`);
  return response.json();
}

const fmt = (value) => {
  if (value == null) return "n/a";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
};

export function mentioned(question, ctx, hint) {
  const known = Object.keys(ctx.tickers ?? {});
  const out = new Set();
  if (hint && known.includes(hint)) out.add(hint);
  for (const match of question.matchAll(/\$?\b([A-Z]{1,5})\b/g)) if (known.includes(match[1])) out.add(match[1]);
  for (const match of question.matchAll(/\$([a-z]{1,5})\b/gi)) if (known.includes(match[1].toUpperCase())) out.add(match[1].toUpperCase());
  const lower = question.toLowerCase();
  for (const symbol of known) {
    const name = (ctx.tickers[symbol].name ?? "").toLowerCase().split(/[ ,.]/)[0];
    if (name.length > 3 && lower.includes(name)) out.add(symbol);
  }
  return [...out].slice(0, 3);
}

function tickerBlock(symbol, row) {
  const lines = [`${symbol} (${row.name}, ${row.sector ?? "n/a"}): price ${row.price ?? "n/a"} (${row.change != null ? `${row.change >= 0 ? "+" : ""}${row.change}% last session` : "change n/a"}).`];
  lines.push(`Rating ${row.rating ?? "not rated"}/10 ${row.label ?? ""}. Factors: ${row.reasons.join(" | ") || "none"}.`);
  lines.push(`RSI14 ${row.rsi14 ?? "n/a"}, 50-day ${row.sma50 ?? "n/a"}, 200-day ${row.sma200 ?? "n/a"}, 1-month ${row.ret1mPct ?? "n/a"}%, from 52w high ${row.fromHighPct ?? "n/a"}%.`);
  if (row.options) lines.push(`Options ${row.options.date}: call premium ${fmt(row.options.callPremium)}, put premium ${fmt(row.options.putPremium)}, net gamma per 1% ${fmt(row.options.netGexPer1pct)}, gamma flip ${row.options.flip ?? "n/a"}, dealers ${row.options.regime ?? "n/a"} gamma${row.options.regime === "long" ? " (their hedging tends to dampen moves: they sell rallies and buy dips)" : row.options.regime === "short" ? " (their hedging tends to amplify moves: they buy rallies and sell dips)" : ""}.`);
  return lines.join("\n");
}

export function buildPrompt(ctx, symbols) {
  const parts = [];
  parts.push(`DATA AS OF ${ctx.generatedAt}. Prices about 15 minutes delayed when captured.`);
  parts.push(`MARKET PULSE ${ctx.pulse?.score ?? "n/a"}/100 (${ctx.pulse?.label ?? "n/a"}). ${(ctx.pulse?.components ?? []).map((c) => `${c.label}: ${c.score ?? "not scored"} — ${c.reading}`).join(" | ")}`);
  for (const symbol of symbols) parts.push(tickerBlock(symbol, ctx.tickers[symbol]));
  if (!symbols.length) {
    const rated = Object.entries(ctx.tickers).filter(([, row]) => row.rating != null).sort((a, b) => b[1].rating - a[1].rating);
    parts.push(`TOP RATED: ${rated.slice(0, 6).map(([s, r]) => `${s} ${r.rating} (${r.change ?? "n/a"}%)`).join(", ")}. LOWEST: ${rated.slice(-6).map(([s, r]) => `${s} ${r.rating} (${r.change ?? "n/a"}%)`).join(", ")}.`);
  }
  const flow = (ctx.flow ?? []).filter((row) => !symbols.length || symbols.includes(row.ticker)).slice(0, symbols.length ? 10 : 15);
  if (flow.length) parts.push(`LARGEST RECENT PRINTS:\n${flow.map((row) => `- ${row.at.slice(0, 16)}Z ${row.ticker} ${row.type} ${row.sentiment}: ${row.text}`).join("\n")}`);
  const events = (ctx.events ?? []).filter((row) => !symbols.length || symbols.includes(row.ticker)).slice(0, 8);
  if (events.length) parts.push(`FILINGS AND EVENTS:\n${events.map((row) => `- ${row.at.slice(0, 10)} ${row.ticker} ${row.type}: ${row.text}`).join("\n")}`);
  if (ctx.earnings?.length) parts.push(`EARNINGS AHEAD: ${ctx.earnings.map((row) => `${row.ticker} ${row.date} implied ±${row.impliedMovePct}% (avg actual ${row.avgMovePct}%)`).join("; ")}`);
  const heads = (ctx.headlines ?? []).filter((row) => !symbols.length || symbols.includes(row.ticker)).slice(0, 6);
  if (heads.length) parts.push(`DESK HEADLINES:\n${heads.map((row) => `- ${row.day} ${row.headline}`).join("\n")}`);
  return parts.join("\n\n");
}

const SYSTEM = `You are the TradeHax AI analyst on tradehaxai.tech. Answer in plain trader English, in 2 to 6 short sentences or a few bullets.
Rules:
- Use ONLY the DATA block below. Quote its numbers (price change, rating and its reasons, Market Pulse parts, flow prints, filings, earnings, headlines).
- For "why is X moving" or "what is happening" questions, describe what the data shows: the move, what the rating reasons say, the largest prints and any headline. Say plainly that the data shows positioning, not the news cause, unless a headline gives one.
- Only if the data has nothing relevant, say so in one sentence and point to the best page (/alerts/, /gex/, /ticker/SYM/, /news/, /outlook/).
- Start with the answer itself. Never repeat the words DATA or the block labels.
- Never invent prices, targets, news, analyst ratings or accuracy figures. No price predictions.
- Ratings and the Market Pulse are rules-based scores; describe them as such.
- Do not tell the user to buy or sell. End with nothing else; the site adds its own disclaimer.`;

export function fallbackAnswer(ctx, symbols) {
  if (symbols.length) {
    return symbols
      .map((symbol) => {
        const row = ctx.tickers[symbol];
        const top = row.reasons.slice(0, 3).map((reason) => reason.replace(/^[^:]+: /, "")).join(" ");
        return `${symbol} last ${row.price ?? "n/a"} (${row.change != null ? `${row.change >= 0 ? "+" : ""}${row.change}%` : "n/a"}). Rules-based rating ${row.rating ?? "n/a"}/10 (${row.label ?? "not rated"}). ${top}`;
      })
      .join("\n\n");
  }
  const flow = (ctx.flow ?? []).slice(0, 3).map((row) => `${row.ticker} ${row.text}`).join("; ");
  return `Market Pulse ${ctx.pulse?.score ?? "n/a"}/100 (${ctx.pulse?.label ?? "n/a"}). ${(ctx.pulse?.components ?? []).filter((c) => c.score != null).map((c) => `${c.label} ${c.score}`).join(", ")}.${flow ? ` Largest recent prints: ${flow}.` : ""}`;
}

// Both counters are reserved atomically before inference. D1 is required so parallel
// requests cannot race the service cap or an individual's allowance. A failed model
// attempt still consumes the reserved slot: it may already have consumed AI resources.
const PRO_RESERVE = 60;
const MAX_REQUEST_BYTES = 16_384;

export async function allowance(env, ip, auth) {
  const pro = auth?.plan === "pro";
  const limit = pro ? PRO_AI_DAILY : FREE_AI_DAILY;
  const day = utcDay();
  const who = pro ? `pro:${auth.user.id}` : `free:${(await sha256Hex(`tradehax:${ip}`)).slice(0, 24)}`;
  return { pro, limit, key: `${who}:${day}`, day };
}
export async function reserveAnswer(env, quota) {
  if (!env.DB) return { ok: false, reason: "quota-unavailable" };
  const global = `global:${quota.day}`;
  // Reconcile the legacy global KV count with a monotonic D1 watermark, including
  // late old-version writes during the 100% cutover. D1 batch is transactional.
  // KV is eventually consistent; never deliberately split traffic with the old version.
  if (!env.USAGE) return {ok:false,reason:"quota-unavailable"};
  const raw = await env.USAGE.get(`day:${quota.day}`);
  const count = raw == null ? 0 : Number(raw);
  if (!Number.isSafeInteger(count) || count < 0) return {ok:false,reason:"quota-unavailable"};
  const watermark = `legacy-global:${quota.day}`;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO ai_usage(key,day,n) VALUES(?,?,0) ON CONFLICT(key) DO NOTHING").bind(global,quota.day),
    env.DB.prepare("UPDATE ai_usage SET n=n+MAX(0,?-COALESCE((SELECT n FROM ai_usage WHERE key=?),0)) WHERE key=?").bind(count,watermark,global),
    env.DB.prepare("INSERT INTO ai_usage(key,day,n) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET n=MAX(ai_usage.n,excluded.n)").bind(watermark,quota.day,count),
  ]);
  // Earlier D1-enabled deployments already persisted per-user counts; import a legacy
  // KV-only allowance only when no row exists, without overwriting current usage.
  if (!(await env.DB.prepare("SELECT n FROM ai_usage WHERE key = ?").bind(quota.key).first()) && env.USAGE) {
    const raw = await env.USAGE.get(quota.key);
    if (raw != null) {
      const count=Number(raw);
      if (!Number.isSafeInteger(count) || count < 0) return {ok:false,reason:"quota-unavailable"};
      await env.DB.prepare("INSERT INTO ai_usage (key,day,n) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING").bind(quota.key,quota.day,count).run();
    }
  }
  const result = await env.DB.prepare(`
    WITH eligible AS MATERIALIZED (
      SELECT 1 WHERE
        COALESCE((SELECT n FROM ai_usage WHERE key = ?), 0) < ?
        AND COALESCE((SELECT n FROM ai_usage WHERE key = ?), 0) < ?
    ), keys(key) AS (SELECT ? UNION ALL SELECT ?)
    INSERT INTO ai_usage(key,day,n) SELECT keys.key,?,1 FROM keys CROSS JOIN eligible WHERE 1
    ON CONFLICT(key) DO UPDATE SET n = ai_usage.n + 1
    RETURNING key,n
  `).bind(global,quota.pro?DAILY_CAP:DAILY_CAP-PRO_RESERVE,quota.key,quota.limit,global,quota.key,quota.day).all();
  const rows = result.results ?? [];
  if (rows.length === 2) {
    const dayUsed = rows.find(r=>r.key===global)?.n;
    const userUsed = rows.find(r=>r.key===quota.key)?.n;
    if (!Number.isSafeInteger(dayUsed) || !Number.isSafeInteger(userUsed)) return {ok:false,reason:"quota-unavailable"};
    // Retention is opportunistic and never affects admission or the reserved counter.
    if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM ai_usage WHERE day < ?").bind(utcDay(Date.now()-2*86400000)).run().catch(()=>null);
    return {ok:true,used:dayUsed-1,remaining:Math.max(0,quota.limit-userUsed)};
  }
  const user = await env.DB.prepare("SELECT n FROM ai_usage WHERE key = ?").bind(quota.key).first();
  if (Number(user?.n ?? 0) >= quota.limit) return {ok:false,reason:quota.pro?"fair-use":"free-cap",remaining:0};
  return {ok:false,reason:"quota"};
}
async function underIpLimit(env, ip) {
  if (!env.LIMITER) throw new Error("limiter binding unavailable");
  return (await env.LIMITER.limit({key:ip})).success === true;
}
async function readQuestion(request) {
  const size = Number(request.headers.get("content-length") || 0);
  if (size > MAX_REQUEST_BYTES) throw new RangeError("body too large");
  const reader=request.body?.getReader();
  if(!reader) throw new Error("missing body");
  const decoder=new TextDecoder();let bytes=0,text="";
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>MAX_REQUEST_BYTES){await reader.cancel();throw new RangeError("body too large");}
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally {reader.releaseLock();}
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") ?? "";
    if (request.method === "OPTIONS") return new Response(null, { status: ORIGINS.has(origin) ? 204 : 403, headers: cors(origin) });
    if (url.pathname === "/health") return json({ ok: true, model: MODEL_LARGE, fallbackModel: MODEL, largeCap: LARGE_CAP, ai: Boolean(env.AI), limiter: Boolean(env.LIMITER), dailyCap: DAILY_CAP, freePerDay: FREE_AI_DAILY, accounts: Boolean(env.DB && env.SESSION_SECRET), usageStore: Boolean(env.USAGE) }, 200, origin);
    if (url.pathname !== "/v1/chat" || request.method !== "POST") return json({ error: "Not found" }, 404, origin);
    if (!ORIGINS.has(origin)) return json({ error: "This endpoint only answers tradehaxai.tech." }, 403, origin);

    let body;
    try {
      body = await readQuestion(request);
    } catch (error) {
      if (error instanceof RangeError) return json({error:"Request too large."},413,origin);
      return json({ error: "Send JSON: {\"question\": \"...\"}" }, 400, origin);
    }
    const question = typeof body?.question === "string" ? body.question.trim().slice(0,MAX_QUESTION) : "";
    if (!question) return json({ error: "Ask a question." }, 400, origin);
    const hint = typeof body?.ticker === "string" ? body.ticker.toUpperCase().slice(0, 6) : null;
    const history = Array.isArray(body?.history)
      ? body.history.slice(-4).filter((turn) => turn && (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string").map((turn) => ({ role: turn.role, content: turn.content.slice(0, 800) }))
      : [];

    let ctx;
    try {
      ctx = await loadContext();
    } catch (error) {
      return json({ error: "The site data did not load. Try again in a minute.", detail: String(error) }, 503, origin);
    }
    const symbols = mentioned(question, ctx, hint);
    const base = { asOf: ctx.generatedAt, tickers: symbols, model: null, fallback: false };

    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    let allowed;
    try { allowed = await underIpLimit(env, ip); }
    catch { console.warn("AI limiter unavailable"); return json({...base,fallback:true,reason:"limiter-unavailable",answer:fallbackAnswer(ctx,symbols)},200,origin); }
    if (!allowed) return json({ ...base, fallback: true, reason: "rate", answer: fallbackAnswer(ctx, symbols) }, 200, origin);
    const auth = await authenticate(request, env).catch(() => null);
    const quota = await allowance(env, ip, auth);
    const plan = quota.pro ? "pro" : "free";
    const reservation = env.AI
      ? await reserveAnswer(env,quota).catch(()=>({ok:false,reason:"quota-unavailable"}))
      : {ok:false,reason:"quota"};
    if (!reservation.ok) return json({...base,plan,limit:quota.limit,remaining:reservation.remaining??null,fallback:true,reason:reservation.reason,answer:fallbackAnswer(ctx,symbols)},200,origin);
    const model = reservation.used < LARGE_CAP ? MODEL_LARGE : MODEL;

    try {
      const result = await env.AI.run(model, {
        messages: [{ role: "system", content: `${SYSTEM}\n\nDATA\n${buildPrompt(ctx, symbols)}` }, ...history, { role: "user", content: question }],
        max_tokens: 380,
        temperature: 0.2,
      });
      const answer = String(result?.response ?? "").trim().replace(/^DATA[:\s]*/i, "");
      if (!answer) throw new Error("empty");
      return json({ ...base, model, answer, plan, limit: quota.limit, remaining: reservation.remaining }, 200, origin);
    } catch {
      return json({ ...base, fallback: true, reason: "model", plan, limit: quota.limit, remaining: reservation.remaining, answer: fallbackAnswer(ctx, symbols) }, 200, origin);
    }
  },
};

export default worker;
