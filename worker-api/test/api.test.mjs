import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { createD1 } from "./d1-shim.mjs";
import { signStripePayload } from "../src/stripe.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const ORIGIN = "https://tradehaxai.tech";
const WHSEC = "whsec_test_fixture_only";

function fakeStripe() {
  const calls = [];
  const state = { products: new Set(), prices: [], configs: [] };
  const respond = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const handler = async (url, init = {}) => {
    const u = new URL(url);
    if (u.hostname !== "api.stripe.com") throw new Error(`unexpected fetch ${url}`);
    const params = new URLSearchParams(init.body ?? u.search);
    calls.push({ method: init.method, path: u.pathname, params, auth: init.headers?.Authorization });
    const p = u.pathname;
    if (p === "/v1/products/tradehax_pro") return state.products.has("tradehax_pro") ? respond(200, { id: "tradehax_pro" }) : respond(404, { error: { message: "No such product" } });
    if (p === "/v1/products") { state.products.add(params.get("id")); return respond(200, { id: params.get("id") }); }
    if (p === "/v1/prices" && init.method === "GET") return respond(200, { data: state.prices });
    if (p === "/v1/prices") { const price = { id: `price_${params.get("lookup_key")}`, lookup_key: params.get("lookup_key") }; state.prices.push(price); return respond(200, price); }
    if (p === "/v1/billing_portal/configurations" && init.method === "GET") return respond(200, { data: state.configs });
    if (p === "/v1/billing_portal/configurations") { const c = { id: "bpc_1", metadata: { app: "tradehax" } }; state.configs.push(c); return respond(200, c); }
    if (p === "/v1/checkout/sessions" && init.method === "POST") return respond(200, { id: "cs_test_a1", url: "https://checkout.stripe.com/c/pay/cs_test_a1" });
    if (p === "/v1/checkout/sessions/cs_test_a1") return respond(200, { id: "cs_test_a1", status: "complete", mode: "subscription", customer: "cus_test_1", customer_details: { email: "trader@example.com" }, created: Math.floor(Date.now() / 1000) - 60, subscription: fixture("sub_created_trialing").data.object });
    if (p === "/v1/checkout/sessions/cs_test_old") return respond(200, { id: "cs_test_old", status: "complete", mode: "subscription", customer: "cus_test_1", created: Math.floor(Date.now() / 1000) - 3 * 86400 });
    if (p === "/v1/subscriptions/sub_test_1") return respond(200, fixture("sub_created_trialing").data.object);
    if (p === "/v1/customers/cus_test_1") return respond(200, { id: "cus_test_1", email: "trader@example.com" });
    if (p === "/v1/billing_portal/sessions") return respond(200, { url: "https://billing.stripe.com/p/session/test_1" });
    return respond(404, { error: { message: `no route ${p}` } });
  };
  return { calls, handler };
}

describe("tradehax-api", () => {
  let env, stripe;
  const call = (path, { method = "GET", body, token, origin = ORIGIN, headers = {} } = {}) =>
    worker.fetch(new Request(`https://api.test${path}`, { method, headers: { ...(origin ? { Origin: origin } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && typeof body !== "string" ? { "Content-Type": "application/json" } : {}), ...headers }, body: body ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined }), env);

  beforeEach(() => {
    stripe = fakeStripe();
    vi.stubGlobal("fetch", stripe.handler);
    env = { DB: createD1(), SESSION_SECRET: "test-session-secret", STRIPE_SECRET_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: WHSEC };
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reports billing off and refuses checkout until Stripe secrets are set", async () => {
    env = { DB: createD1(), SESSION_SECRET: "s" };
    expect(await (await call("/v1/config")).json()).toMatchObject({ billing: false, trialDays: 7, prices: { month: 29, year: 249 } });
    expect((await call("/v1/checkout", { method: "POST", body: { interval: "month" } })).status).toBe(503);
  });

  it("locks CORS to the site", async () => {
    expect((await call("/v1/config", { origin: "https://evil.example" })).status).toBe(403);
    const pre = await call("/v1/me", { method: "OPTIONS" });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
  });

  it("creates a trial checkout with card required, then signs in from the completed session", async () => {
    const res = await (await call("/v1/checkout", { method: "POST", body: { interval: "year" } })).json();
    expect(res).toMatchObject({ url: expect.stringContaining("checkout.stripe.com"), trial: true });
    const created = stripe.calls.find((c) => c.path === "/v1/checkout/sessions" && c.method === "POST").params;
    expect(created.get("mode")).toBe("subscription");
    expect(created.get("payment_method_collection")).toBe("always");
    expect(created.get("subscription_data[trial_period_days]")).toBe("7");
    expect(created.get("line_items[0][price]")).toBe("price_tradehax_pro_annual");
    expect(created.get("custom_text[submit][message]")).toMatch(/Free for 7 days, then \$249\/year/);
    expect(created.get("success_url")).toBe("https://tradehaxai.tech/account/?checkout={CHECKOUT_SESSION_ID}");

    const signedIn = await (await call("/v1/auth/checkout", { method: "POST", body: { session_id: "cs_test_a1" } })).json();
    expect(signedIn).toMatchObject({ plan: "pro", status: "trialing", email: "trader@example.com" });
    const me = await (await call("/v1/me", { token: signedIn.token })).json();
    expect(me).toMatchObject({ signedIn: true, plan: "pro" });

    // Already Pro: no second checkout.
    expect((await call("/v1/checkout", { method: "POST", body: { interval: "month" }, token: signedIn.token })).status).toBe(409);
    // Portal session for cancel/manage.
    const portal = await (await call("/v1/portal", { method: "POST", token: signedIn.token })).json();
    expect(portal.url).toContain("billing.stripe.com");
    const portalCall = stripe.calls.find((c) => c.path === "/v1/billing_portal/sessions").params;
    expect(portalCall.get("customer")).toBe("cus_test_1");
    expect(portalCall.get("configuration")).toBe("bpc_1");
  });

  it("refuses stale or malformed checkout sign-ins", async () => {
    expect((await call("/v1/auth/checkout", { method: "POST", body: { session_id: "cs_test_old" } })).status).toBe(400);
    expect((await call("/v1/auth/checkout", { method: "POST", body: { session_id: "../../v1/customers" } })).status).toBe(400);
  });

  it("webhook: rejects a bad signature, applies a good one once", async () => {
    const payload = JSON.stringify(fixture("checkout_completed"));
    expect((await call("/v1/stripe/webhook", { method: "POST", body: payload, origin: null, headers: { "Stripe-Signature": "t=1,v1=00" } })).status).toBe(400);
    const header = await signStripePayload(payload, WHSEC);
    const ok = await call("/v1/stripe/webhook", { method: "POST", body: payload, origin: null, headers: { "Stripe-Signature": header } });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ received: true, status: "processed" });
    const again = await (await call("/v1/stripe/webhook", { method: "POST", body: payload, origin: null, headers: { "Stripe-Signature": header } })).json();
    expect(again.status).toBe("duplicate");
  });

  it("device link: one-time, single use; sign out everywhere revokes old tokens", async () => {
    const { token } = await (await call("/v1/auth/checkout", { method: "POST", body: { session_id: "cs_test_a1" } })).json();
    const link = await (await call("/v1/auth/link", { method: "POST", token })).json();
    const code = new URL(link.url).searchParams.get("login");
    const second = await (await call("/v1/auth/redeem", { method: "POST", body: { token: code } })).json();
    expect(second).toMatchObject({ plan: "pro" });
    expect((await call("/v1/auth/redeem", { method: "POST", body: { token: code } })).status).toBe(400);
    expect((await call("/v1/auth/logout-all", { method: "POST", token })).status).toBe(200);
    expect(await (await call("/v1/me", { token })).json()).toMatchObject({ signedIn: false });
    expect(await (await call("/v1/me", { token: second.token })).json()).toMatchObject({ signedIn: false });
  });

  it("a returning customer who already used a trial is billed immediately", async () => {
    const { token } = await (await call("/v1/auth/checkout", { method: "POST", body: { session_id: "cs_test_a1" } })).json();
    const deleted = fixture("sub_deleted");
    deleted.created = Math.floor(Date.now() / 1000) + 10;
    const payload = JSON.stringify(deleted);
    await call("/v1/stripe/webhook", { method: "POST", body: payload, origin: null, headers: { "Stripe-Signature": await signStripePayload(payload, WHSEC) } });
    const res = await (await call("/v1/checkout", { method: "POST", body: { interval: "month" }, token })).json();
    expect(res.trial).toBe(false);
    const created = stripe.calls.filter((c) => c.path === "/v1/checkout/sessions" && c.method === "POST").at(-1).params;
    expect(created.get("subscription_data[trial_period_days]")).toBeNull();
    expect(created.get("customer")).toBe("cus_test_1");
    expect(created.get("custom_text[submit][message]")).toMatch(/billed today/);
  });

  it("catalog setup is idempotent: a second run creates nothing", async () => {
    const { ensureCatalog, stripeClient } = await import("../src/stripe.js");
    const call = stripeClient("sk_test_fixture");
    const first = await ensureCatalog(call);
    const creates = stripe.calls.filter((c) => c.method === "POST").length;
    expect(creates).toBe(4); // product, two prices, portal configuration
    const second = await ensureCatalog(call);
    expect(second).toEqual(first);
    expect(stripe.calls.filter((c) => c.method === "POST").length).toBe(creates);
    const monthly = stripe.calls.find((c) => c.path === "/v1/prices" && c.method === "POST").params;
    expect(monthly.get("unit_amount")).toBe("2900");
    expect(monthly.get("recurring[interval]")).toBe("month");
    const portal = stripe.calls.find((c) => c.path === "/v1/billing_portal/configurations" && c.method === "POST").params;
    expect(portal.get("features[subscription_cancel][enabled]")).toBe("true");
    expect(portal.get("features[subscription_cancel][mode]")).toBe("at_period_end");
  });

  it("email sign-in is unavailable without an email provider", async () => {
    expect((await call("/v1/auth/email", { method: "POST", body: { email: "a@b.co" } })).status).toBe(503);
  });

  it("meters abliterated Qwen tokens and refuses a censored model id", async () => {
    const session = "qwen-sess-test-01";
    expect((await call("/v1/qwen/usage", { method: "POST", body: { session, model: "Qwen/Qwen2.5-7B-Instruct", prompt_tokens: 10, completion_tokens: 10 } })).status).toBe(400);
    const first = await call("/v1/qwen/usage", { method: "POST", body: { session, model: "huihui-ai/Qwen2.5-7B-Instruct-abliterated-v2", prompt_tokens: 100, completion_tokens: 50 } });
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, billed: 150, used: 150, remaining: 25000 - 150 });
    const status = await (await call(`/v1/qwen/usage?session=${session}`)).json();
    expect(status).toMatchObject({ used: 150, unit: "tokens", model: "huihui-ai/Qwen2.5-7B-Instruct-abliterated-v2" });
  });
});
