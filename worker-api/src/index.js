// tradehax-api: accounts, Pro entitlements and Stripe billing for tradehaxai.tech.
// Cloudflare Workers free plan + D1. Billing switches on when STRIPE_SECRET_KEY and
// STRIPE_WEBHOOK_SECRET are set; until then /v1/config reports billing:false and the site shows
// "checkout opening soon". Sessions are HS256 bearer tokens (SESSION_SECRET), kept in the
// browser's localStorage and sent in the Authorization header, so no third-party cookies.
import { authenticate } from "./auth.js";
import { bumpSessionVersion, linkCustomer, recentLoginTokens, redeemLoginToken, storeLoginToken, subscriptionsFor, upsertSubscription, userByEmail } from "./db.js";
import { emailEnabled, loginEmail, sendEmail, trialEndingEmail } from "./email.js";
import { accountView, PRICES, TRIAL_DAYS, usedTrial } from "./entitlements.js";
import { randomToken, sessionPayload, sha256Hex, signToken, verifyPassword } from "./session.js";
import { beginSchwabConnect, completeSchwabConnect, disconnectSchwab, previewSchwabOrder, SchwabError, schwabAccounts, schwabConfigured, schwabOrders, schwabStatus, submitSchwabOrder } from "./schwab.js";
import { checkoutParams, ensureCatalog, stripeClient, verifyStripeSignature } from "./stripe.js";
import { processEvent } from "./webhook.js";

const PROD_ORIGINS = ["https://tradehaxai.tech", "https://www.tradehaxai.tech"];
const LINK_TTL = 15 * 60;

function origins(env) {
  return new Set([...PROD_ORIGINS, ...String(env.DEV_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean)]);
}

function cors(origin, env) {
  return origins(env).has(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}

function json(body, status, origin, env) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origin, env) } });
}

const billingReady = (env) => Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.DB && env.SESSION_SECRET);
const site = (env) => (env.SITE_URL || "https://tradehaxai.tech").replace(/\/+$/, "");

let catalog = null;
async function prices(env, call) {
  if (env.STRIPE_PRICE_MONTHLY && env.STRIPE_PRICE_ANNUAL && env.STRIPE_PORTAL_CONFIG) return { monthly: env.STRIPE_PRICE_MONTHLY, annual: env.STRIPE_PRICE_ANNUAL, portal: env.STRIPE_PORTAL_CONFIG };
  if (!catalog) catalog = await ensureCatalog(call);
  return { monthly: env.STRIPE_PRICE_MONTHLY || catalog.monthly, annual: env.STRIPE_PRICE_ANNUAL || catalog.annual, portal: env.STRIPE_PORTAL_CONFIG || catalog.portal };
}

async function issue(env, user) {
  return signToken(sessionPayload(user), env.SESSION_SECRET);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function limited(env, request, bucket) {
  if (!env.LIMITER) return false;
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const { success } = await env.LIMITER.limit({ key: `${bucket}:${ip}` });
  return !success;
}

async function sessionFromCheckout(env, call, sessionId) {
  const session = await call("GET", `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, { expand: ["subscription"] });
  const nowSec = Math.floor(Date.now() / 1000);
  if (session.status !== "complete" || session.mode !== "subscription" || !session.customer) return { error: "That checkout is not complete." };
  if (nowSec - session.created > 86400) return { error: "That checkout link has expired. Use email sign-in or the billing portal link instead." };
  const user = await linkCustomer(env.DB, { customerId: session.customer, email: session.customer_details?.email ?? session.customer_email, userId: session.client_reference_id });
  if (session.subscription && typeof session.subscription === "object") await upsertSubscription(env.DB, session.subscription, user.id, nowSec);
  return { user };
}

async function handle(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin") ?? "";
  const reply = (body, status = 200) => json(body, status, origin, env);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (request.method === "OPTIONS") return new Response(null, { status: origins(env).has(origin) ? 204 : 403, headers: cors(origin, env) });
  if (path === "/health") return reply({ ok: true, db: Boolean(env.DB), session: Boolean(env.SESSION_SECRET), billing: billingReady(env), email: emailEnabled(env) });
  if (path === "/v1/schwab/callback" && request.method === "GET") {
    try {
      return Response.redirect(await completeSchwabConnect(env, url), 302);
    } catch (error) {
      console.error("Schwab OAuth callback failed", String(error?.message ?? error).slice(0, 200));
      return Response.redirect(`${site(env)}/account/?schwab=error`, 302);
    }
  }

  // Stripe calls this server-to-server: no Origin, authenticated by signature.
  if (path === "/v1/stripe/webhook" && request.method === "POST") {
    if (!env.STRIPE_WEBHOOK_SECRET || !env.DB) return new Response("webhook not configured", { status: 503 });
    const payload = await request.text();
    const ok = await verifyStripeSignature(payload, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET);
    if (!ok) return new Response("bad signature", { status: 400 });
    const event = JSON.parse(payload);
    const call = env.STRIPE_SECRET_KEY ? stripeClient(env.STRIPE_SECRET_KEY) : null;
    try {
      const result = await processEvent(env.DB, event, {
        fetchSubscription: call ? (id) => call("GET", `/v1/subscriptions/${id}`) : undefined,
        fetchCustomer: call ? (id) => call("GET", `/v1/customers/${id}`) : undefined,
        onTrialWillEnd: async (user, row) => {
          if (user.email && row.trial_end && row.status === "trialing" && !row.cancel_at_period_end) await sendEmail(env, { to: user.email, ...trialEndingEmail({ trialEnd: row.trial_end, interval: row.interval }) });
        },
      });
      return new Response(JSON.stringify({ received: true, ...result }), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (error) {
      // 500 makes Stripe retry with backoff; the event is not marked processed.
      console.error("webhook failed", event?.type, String(error).slice(0, 200));
      return new Response("processing failed", { status: 500 });
    }
  }

  if (!path.startsWith("/v1/")) return reply({ error: "Not found" }, 404);
  if (!origins(env).has(origin)) return reply({ error: "This API only answers tradehaxai.tech." }, 403);

  if (path === "/v1/config" && request.method === "GET") {
    return reply({ billing: billingReady(env), emailLogin: emailEnabled(env) && Boolean(env.DB), passwordLogin: Boolean(env.DB && env.SESSION_SECRET), schwabConfigured: schwabConfigured(env), trialDays: TRIAL_DAYS, prices: { month: PRICES.month.amount / 100, year: PRICES.year.amount / 100 }, portalLoginUrl: env.STRIPE_PORTAL_LOGIN_URL || null });
  }

  if (path.startsWith("/v1/schwab/")) {
    const auth = await authenticate(request, env);
    if (!auth) return reply({ error: "signed_out" }, 401);
    if (await limited(env, request, "schwab")) return reply({ error: "Too many Schwab requests. Try again in a minute." }, 429);
    try {
      if (path === "/v1/schwab/status" && request.method === "GET") return reply(await schwabStatus(env, auth.user.id));
      if (!schwabConfigured(env)) return reply({error:"Schwab account access is not configured."},503);
      if (path === "/v1/schwab/connect" && request.method === "POST") return reply(await beginSchwabConnect(env, auth.user.id));
      if (path === "/v1/schwab/disconnect" && request.method === "POST") return reply(await disconnectSchwab(env, auth.user.id));
      if (path === "/v1/schwab/accounts" && request.method === "GET") return reply(await schwabAccounts(env, auth.user.id));
      if (path === "/v1/schwab/orders" && request.method === "GET") return reply(await schwabOrders(env, auth.user.id, url.searchParams.get("accountHash"), url.searchParams.get("from"), url.searchParams.get("to")));
      if (path === "/v1/schwab/orders/preview" && request.method === "POST") return reply(await previewSchwabOrder(env, auth.user.id, await readJson(request)));
      if (path === "/v1/schwab/orders" && request.method === "POST") {
        const result = await submitSchwabOrder(env, auth.user.id, (await readJson(request)).approvalToken);
        return reply(result, result.status === 201 ? 201 : 200);
      }
      return reply({ error: "Not found" }, 404);
    } catch (error) {
      if (error instanceof SchwabError) return reply({ error: error.message }, error.status);
      throw error;
    }
  }

  if (path === "/v1/me" && request.method === "GET") {
    const auth = await authenticate(request, env);
    if (!auth) return reply({ signedIn: false, plan: "free" });
    // Sliding session: re-issue once the token is a week old.
    const fresh = Math.floor(Date.now() / 1000) - (auth.payload.iat ?? 0) > 7 * 86400 ? await issue(env, auth.user) : undefined;
    return reply({ ...auth.account, token: fresh });
  }

  if (path === "/v1/checkout" && request.method === "POST") {
    if (!billingReady(env)) return reply({ error: "billing_not_configured", message: "Checkout is opening soon." }, 503);
    if (await limited(env, request, "checkout")) return reply({ error: "Too many requests. Try again in a minute." }, 429);
    const body = await readJson(request);
    const interval = body.interval === "year" ? "year" : "month";
    const auth = await authenticate(request, env);
    if (auth?.plan === "pro") return reply({ error: "already_pro", message: "You already have Pro. Manage it from your account." }, 409);
    const call = stripeClient(env.STRIPE_SECRET_KEY);
    const catalogIds = await prices(env, call);
    const email = typeof body.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ? body.email.trim().toLowerCase() : null;
    const known = auth?.user ?? (email ? await userByEmail(env.DB, email) : null);
    const rows = known ? await subscriptionsFor(env.DB, known.id) : [];
    const trial = !usedTrial(rows);
    const session = await call(
      "POST",
      "/v1/checkout/sessions",
      checkoutParams({ price: interval === "year" ? catalogIds.annual : catalogIds.monthly, interval, trial, customerId: auth?.user?.stripe_customer_id ?? null, email: auth?.user?.stripe_customer_id ? null : auth?.user?.email ?? email, userId: auth?.user?.id ?? null, site: site(env) }),
    );
    return reply({ url: session.url, trial });
  }

  if (path === "/v1/portal" && request.method === "POST") {
    if (!billingReady(env)) return reply({ error: "billing_not_configured" }, 503);
    const auth = await authenticate(request, env);
    if (!auth) return reply({ error: "signed_out" }, 401);
    if (!auth.user.stripe_customer_id) return reply({ error: "no_billing", message: "There is no billing account on this sign-in yet." }, 404);
    const call = stripeClient(env.STRIPE_SECRET_KEY);
    const { portal } = await prices(env, call);
    const session = await call("POST", "/v1/billing_portal/sessions", { customer: auth.user.stripe_customer_id, return_url: `${site(env)}/account/`, ...(portal ? { configuration: portal } : {}) });
    return reply({ url: session.url });
  }

  if (path === "/v1/auth/checkout" && request.method === "POST") {
    if (!billingReady(env)) return reply({ error: "billing_not_configured" }, 503);
    const body = await readJson(request);
    if (typeof body.session_id !== "string" || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(body.session_id)) return reply({ error: "Missing checkout session." }, 400);
    const result = await sessionFromCheckout(env, stripeClient(env.STRIPE_SECRET_KEY), body.session_id);
    if (result.error) return reply({ error: result.error }, 400);
    const rows = await subscriptionsFor(env.DB, result.user.id);
    return reply({ token: await issue(env, result.user), ...accountView(result.user, rows) });
  }

  if (path === "/v1/auth/password" && request.method === "POST") {
    if (!env.DB || !env.SESSION_SECRET) return reply({ error: "unavailable" }, 503);
    if (await limited(env, request, "password")) return reply({ error: "Too many requests. Try again in a minute." }, 429);
    const body = await readJson(request);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email.includes("@") || password.length < 8) return reply({ error: "Invalid email or password." }, 400);
    const user = await userByEmail(env.DB, email);
    // Same generic error whether the email exists or the password is wrong.
    if (!user || !user.password_hash || !(await verifyPassword(password, user.password_hash))) {
      return reply({ error: "Invalid email or password." }, 401);
    }
    const rows = await subscriptionsFor(env.DB, user.id);
    return reply({ token: await issue(env, user), ...accountView(user, rows) });
  }

  if (path === "/v1/auth/email" && request.method === "POST") {
    if (!emailEnabled(env) || !env.DB || !env.SESSION_SECRET) return reply({ error: "email_login_unavailable" }, 503);
    if (await limited(env, request, "email")) return reply({ error: "Too many requests. Try again in a minute." }, 429);
    const body = await readJson(request);
    const user = await userByEmail(env.DB, body.email);
    // Same reply whether or not the address has an account, so the form can't be used to probe emails.
    if (user && (await recentLoginTokens(env.DB, user.id, Math.floor(Date.now() / 1000) - 60)) === 0) {
      const token = randomToken();
      await storeLoginToken(env.DB, { hash: await sha256Hex(token), userId: user.id, purpose: "email", ttlSec: LINK_TTL });
      await sendEmail(env, { to: user.email, ...loginEmail(`${site(env)}/account/?login=${token}`) });
    }
    return reply({ ok: true });
  }

  if (path === "/v1/auth/link" && request.method === "POST") {
    const auth = await authenticate(request, env);
    if (!auth) return reply({ error: "signed_out" }, 401);
    const token = randomToken();
    await storeLoginToken(env.DB, { hash: await sha256Hex(token), userId: auth.user.id, purpose: "device", ttlSec: LINK_TTL });
    return reply({ url: `${site(env)}/account/?login=${token}`, expiresIn: LINK_TTL });
  }

  if (path === "/v1/auth/redeem" && request.method === "POST") {
    if (!env.DB || !env.SESSION_SECRET) return reply({ error: "unavailable" }, 503);
    if (await limited(env, request, "redeem")) return reply({ error: "Too many requests. Try again in a minute." }, 429);
    const body = await readJson(request);
    if (typeof body.token !== "string" || body.token.length < 20 || body.token.length > 100) return reply({ error: "That sign-in link is not valid." }, 400);
    const user = await redeemLoginToken(env.DB, await sha256Hex(body.token));
    if (!user) return reply({ error: "That sign-in link was already used or has expired. Ask for a new one." }, 400);
    const rows = await subscriptionsFor(env.DB, user.id);
    return reply({ token: await issue(env, user), ...accountView(user, rows) });
  }

  if (path === "/v1/auth/logout-all" && request.method === "POST") {
    const auth = await authenticate(request, env);
    if (!auth) return reply({ error: "signed_out" }, 401);
    await bumpSessionVersion(env.DB, auth.user.id);
    return reply({ ok: true });
  }

  return reply({ error: "Not found" }, 404);
}

const worker = {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error("tradehax-api", String(error).slice(0, 300));
      const origin = request.headers.get("Origin") ?? "";
      return json({ error: "Something went wrong on our side. Try again in a minute." }, 500, origin, env);
    }
  },
};

export default worker;
