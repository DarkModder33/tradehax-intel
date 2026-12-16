import { authenticate } from "./auth.js";
import { FREE_QWEN_DAILY_TOKENS, PRO_QWEN_DAILY_TOKENS, utcDay } from "./entitlements.js";

const SESSION = /^[A-Za-z0-9_-]{8,80}$/;
const ABLITERATED = /abliterated|uncensored/i;
const QWEN = /qwen/i;

export function clampTokens(value, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), max);
}

export function assertQwenModel(model) {
  const id = String(model ?? "");
  if (!QWEN.test(id) || !ABLITERATED.test(id)) return "Only an abliterated / uncensored Qwen checkpoint is allowed.";
  return null;
}

function keyFor(auth, session, day) {
  return auth?.user ? `user:${auth.user.id}:${day}` : `sess:${session}:${day}`;
}

async function usedTokens(db, key) {
  return Number((await db.prepare("SELECT tokens FROM qwen_usage WHERE key = ?").bind(key).first())?.tokens ?? 0);
}

export async function qwenStatus(env, request, session) {
  if (!SESSION.test(session)) return { status: 400, body: { error: "session required" } };
  const auth = await authenticate(request, env);
  const day = utcDay();
  const limit = auth?.plan === "pro" ? PRO_QWEN_DAILY_TOKENS : FREE_QWEN_DAILY_TOKENS;
  const used = env.DB ? await usedTokens(env.DB, keyFor(auth, session, day)) : 0;
  return {
    status: 200,
    body: {
      model: "huihui-ai/Qwen2.5-7B-Instruct-abliterated-v2",
      plan: auth?.plan === "pro" ? "pro" : "free",
      day,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      unit: "tokens",
    },
  };
}

export async function qwenConsume(env, request, body) {
  const session = typeof body?.session === "string" ? body.session : "";
  if (!SESSION.test(session)) return { status: 400, body: { error: "session required" } };
  const modelError = assertQwenModel(body?.model);
  if (modelError) return { status: 400, body: { error: modelError } };
  const prompt = clampTokens(body?.prompt_tokens, 8192);
  const completion = clampTokens(body?.completion_tokens, 4096);
  const add = prompt + completion;
  if (add < 1) return { status: 400, body: { error: "token counts required" } };
  const auth = await authenticate(request, env);
  const day = utcDay();
  const limit = auth?.plan === "pro" ? PRO_QWEN_DAILY_TOKENS : FREE_QWEN_DAILY_TOKENS;
  const key = keyFor(auth, session, day);
  const used = env.DB ? await usedTokens(env.DB, key) : 0;
  if (used >= limit) {
    return { status: 402, body: { error: "quota", used, limit, remaining: 0, plan: auth?.plan === "pro" ? "pro" : "free" } };
  }
  const next = Math.min(limit, used + add);
  if (env.DB) {
    await env.DB.prepare("INSERT INTO qwen_usage (key, day, tokens) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET tokens = excluded.tokens").bind(key, day, next).run();
    if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM qwen_usage WHERE day < ?").bind(utcDay(Date.now() - 2 * 86400000)).run();
  }
  return {
    status: 200,
    body: {
      ok: true,
      billed: next - used,
      used: next,
      limit,
      remaining: Math.max(0, limit - next),
      plan: auth?.plan === "pro" ? "pro" : "free",
    },
  };
}
