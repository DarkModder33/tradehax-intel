import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker, { buildPrompt, fallbackAnswer, mentioned } from "./index.js";

const ctx = JSON.parse(readFileSync(process.env.CTX ?? "/tmp/d/data/ai-context.json", "utf8"));
assert.deepEqual(mentioned("why is NVDA down?", ctx), ["NVDA"]);
assert.deepEqual(mentioned("what about tesla and $aapl", ctx).sort(), ["AAPL", "TSLA"]);
assert.deepEqual(mentioned("is the market overbought", ctx), []);
const prompt = buildPrompt(ctx, ["NVDA"]);
assert.match(prompt, /NVDA \(NVIDIA/);
assert.ok(prompt.length < 9000, `prompt ${prompt.length} chars`);
assert.ok(buildPrompt(ctx, []).length < 12000);
assert.match(fallbackAnswer(ctx, ["NVDA"]), /Rules-based rating/);

global.fetch = async () => new Response(JSON.stringify(ctx), { status: 200 });
const call = (origin, body, env = {}, ip = "1.2.3.4", token) => worker.fetch(new Request("https://x/v1/chat", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }), env);
assert.equal((await call("https://evil.example", { question: "hi" })).status, 403);
const capped = await (await call("https://tradehaxai.tech", { question: "why is NVDA down" })).json();
assert.equal(capped.fallback, true);
const ok = await (await call("https://tradehaxai.tech", { question: "why is NVDA down" }, { AI: { run: async (_model, input) => ({ response: `ok ${input.messages.length}` }) } })).json();
assert.equal(ok.answer, "ok 2");
const labeled = await (await call("https://tradehaxai.tech", { question: "pulse?" }, { AI: { run: async () => ({ response: "DATA\nPulse is 57." }) } })).json();
assert.equal(labeled.answer, "Pulse is 57.");
const broken = await (await call("https://tradehaxai.tech", { question: "pulse?" }, { AI: { run: async () => { throw new Error("4006 quota"); } } })).json();
assert.equal(broken.fallback, true);
assert.match(broken.answer, /Market Pulse/);
for (let i = 0; i < 6; i++) await call("https://tradehaxai.tech", { question: "x" });
assert.equal((await (await call("https://tradehaxai.tech", { question: "x" })).json()).reason, "rate");
// Free daily allowance (5 per visitor) and Pro (fair use) with a real session token + D1.
const { createD1 } = await import("../worker-api/test/d1-shim.mjs");
const { signToken, sessionPayload } = await import("../worker-api/src/session.js");
const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) }; };
const ai = { run: async () => ({ response: "fine" }) };
const freeEnv = { AI: ai, USAGE: kv() };
const remaining = [];
for (let i = 0; i < 5; i++) remaining.push((await (await call("https://tradehaxai.tech", { question: "q" }, freeEnv, `10.0.0.${i % 2}`)).json()).remaining);
// Two IPs share nothing: 10.0.0.0 used 3, 10.0.0.1 used 2.
assert.deepEqual(remaining, [4, 4, 3, 3, 2]);
const ipEnv = { AI: ai, USAGE: kv() };
for (let i = 0; i < 5; i++) assert.equal((await (await call("https://tradehaxai.tech", { question: "q" }, ipEnv, "10.1.1.1")).json()).fallback, false);
const sixth = await (await call("https://tradehaxai.tech", { question: "q" }, ipEnv, "10.1.1.1")).json();
assert.equal(sixth.reason, "free-cap");
assert.equal(sixth.plan, "free");
const DB = createD1();
const now = Math.floor(Date.now() / 1000);
await DB.prepare("INSERT INTO users (id, email, stripe_customer_id, session_version, created_at, updated_at) VALUES ('u1', 'p@x.co', 'cus_1', 1, 0, 0)").run();
await DB.prepare("INSERT INTO subscriptions (id, user_id, status, trial_end, current_period_end, event_created, updated_at) VALUES ('sub_1', 'u1', 'trialing', ?, ?, 1, 1)").bind(now + 86400, now + 86400).run();
const proEnv = { AI: ai, USAGE: kv(), DB, SESSION_SECRET: "test-secret" };
const token = await signToken(sessionPayload({ id: "u1", session_version: 1 }), "test-secret");
for (let i = 0; i < 6; i++) {
  const r = await (await call("https://tradehaxai.tech", { question: "q" }, proEnv, `10.2.2.${i}`, token)).json();
  assert.equal(r.plan, "pro");
  assert.equal(r.fallback, false);
}
// Free cap counted in D1 (the production path).
const freeDb = { AI: ai, DB: createD1(), SESSION_SECRET: "test-secret" };
for (let i = 0; i < 5; i++) assert.equal((await (await call("https://tradehaxai.tech", { question: "q" }, freeDb, "10.4.4.4")).json()).fallback, false);
assert.equal((await (await call("https://tradehaxai.tech", { question: "q" }, freeDb, "10.4.4.4")).json()).reason, "free-cap");
const forged = await (await call("https://tradehaxai.tech", { question: "q" }, proEnv, "10.3.3.3", token.slice(0, -2) + "xx")).json();
assert.equal(forged.plan, "free");
console.log("worker-ai tests passed; NVDA prompt", prompt.length, "chars; market prompt", buildPrompt(ctx, []).length);
