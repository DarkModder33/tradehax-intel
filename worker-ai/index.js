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
const memoryHits = new Map();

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

/** Counts today's answers. Returns the number already used, or null when the daily cap is reached. */
// The last PRO_RESERVE answers of the daily budget are kept for Pro members.
const PRO_RESERVE = 60;

async function claimDailyAnswer(env, pro = false) {
  if (!env.USAGE) return 0;
  const key = `day:${new Date().toISOString().slice(0, 10)}`;
  const used = Number((await env.USAGE.get(key)) ?? 0);
  if (used >= (pro ? DAILY_CAP : DAILY_CAP - PRO_RESERVE)) return null;
  await env.USAGE.put(key, String(used + 1), { expirationTtl: 172800 });
  return used;
}

/**
 * Per-person daily allowance: 5 for free visitors (by hashed IP), a fair-use 200 for Pro members.
 * Counted in D1 when bound (strongly consistent, 100k free writes a day); KV is the fallback.
 */
export async function allowance(env, ip, auth) {
  const pro = auth?.plan === "pro";
  const limit = pro ? PRO_AI_DAILY : FREE_AI_DAILY;
  const day = utcDay();
  const who = pro ? `pro:${auth.user.id}` : `free:${(await sha256Hex(`tradehax:${ip}`)).slice(0, 24)}`;
  const key = `${who}:${day}`;
  let used = 0;
  if (env.DB) used = Number((await env.DB.prepare("SELECT n FROM ai_usage WHERE key = ?").bind(key).first().catch(() => null))?.n ?? 0);
  else if (env.USAGE) used = Number((await env.USAGE.get(key)) ?? 0);
  else return { pro, limit, used: 0, key: null, day };
  return { pro, limit, used, key, day };
}

async function spendAllowance(env, quota) {
  if (!quota.key) return;
  if (env.DB) {
    await env.DB.prepare("INSERT INTO ai_usage (key, day, n) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET n = n + 1").bind(quota.key, quota.day).run().catch(() => null);
    if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM ai_usage WHERE day < ?").bind(utcDay(Date.now() - 2 * 86400000)).run().catch(() => null);
  } else if (env.USAGE) await env.USAGE.put(quota.key, String(quota.used + 1), { expirationTtl: 172800 });
}

async function underIpLimit(env, ip) {
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: ip });
    return success;
  }
  const now = Date.now();
  const hits = (memoryHits.get(ip) ?? []).filter((at) => now - at < 60000);
  hits.push(now);
  memoryHits.set(ip, hits);
  return hits.length <= 6;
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
      body = await request.json();
    } catch {
      return json({ error: "Send JSON: {\"question\": \"...\"}" }, 400, origin);
    }
    const question = String(body?.question ?? "").trim().slice(0, MAX_QUESTION);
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
    if (!(await underIpLimit(env, ip))) return json({ ...base, fallback: true, reason: "rate", answer: fallbackAnswer(ctx, symbols) }, 200, origin);
    const auth = await authenticate(request, env).catch(() => null);
    const quota = await allowance(env, ip, auth);
    const plan = quota.pro ? "pro" : "free";
    if (quota.used >= quota.limit) return json({ ...base, plan, limit: quota.limit, remaining: 0, fallback: true, reason: quota.pro ? "fair-use" : "free-cap", answer: fallbackAnswer(ctx, symbols) }, 200, origin);
    const used = env.AI ? await claimDailyAnswer(env, quota.pro) : null;
    if (used == null) return json({ ...base, plan, fallback: true, reason: "quota", answer: fallbackAnswer(ctx, symbols) }, 200, origin);
    const model = used < LARGE_CAP ? MODEL_LARGE : MODEL;

    try {
      const result = await env.AI.run(model, {
        messages: [{ role: "system", content: `${SYSTEM}\n\nDATA\n${buildPrompt(ctx, symbols)}` }, ...history, { role: "user", content: question }],
        max_tokens: 380,
        temperature: 0.2,
      });
      const answer = String(result?.response ?? "").trim().replace(/^DATA[:\s]*/i, "");
      if (!answer) throw new Error("empty");
      await spendAllowance(env, quota);
      return json({ ...base, model, answer, plan, limit: quota.limit, remaining: Math.max(0, quota.limit - quota.used - 1) }, 200, origin);
    } catch (error) {
      return json({ ...base, fallback: true, reason: "model", detail: String(error).slice(0, 200), answer: fallbackAnswer(ctx, symbols) }, 200, origin);
    }
  },
};

export default worker;
