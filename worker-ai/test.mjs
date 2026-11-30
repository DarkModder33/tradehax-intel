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
const call = (origin, body, env = {}) => worker.fetch(new Request("https://x/v1/chat", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" }, body: JSON.stringify(body) }), env);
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
console.log("worker-ai tests passed; NVDA prompt", prompt.length, "chars; market prompt", buildPrompt(ctx, []).length);
