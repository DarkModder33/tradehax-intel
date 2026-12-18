// Minimal Stripe REST client (form-encoded, no SDK), webhook signature verification and the
// idempotent catalog setup shared by the Worker and scripts/stripe-setup.mjs.
import { hmacHex, safeEqual } from "./session.js";
import { PRICES, TRIAL_DAYS } from "./entitlements.js";

export const API_VERSION = "2025-03-31.basil";
export const PRODUCT_ID = "tradehax_pro";
const SITE = "https://tradehaxai.tech";

/** Stripe's bracket encoding: { a: { b: [1, 2] } } → a[b][0]=1&a[b][1]=2 */
export function formEncode(params, prefix = "", out = new URLSearchParams()) {
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item !== null && typeof item === "object") formEncode(item, `${name}[${index}]`, out);
        else out.append(`${name}[${index}]`, String(item));
      });
    } else if (typeof value === "object") formEncode(value, name, out);
    else out.append(name, String(value));
  }
  return out;
}

export class StripeError extends Error {
  constructor(status, body) {
    super(body?.error?.message ?? `Stripe ${status}`);
    this.status = status;
    this.code = body?.error?.code ?? null;
    this.type = body?.error?.type ?? null;
  }
}

/** Returns call(method, path, params, idempotencyKey?) bound to a secret key. */
export function stripeClient(secretKey, fetchImpl = fetch) {
  return async function call(method, path, params, idempotencyKey) {
    const headers = { Authorization: `Bearer ${secretKey}`, "Stripe-Version": API_VERSION };
    let url = `https://api.stripe.com${path}`;
    let body;
    if (params && method === "GET") url += `?${formEncode(params)}`;
    else if (params) {
      body = formEncode(params).toString();
      headers["Content-Type"] = "application/x-www-form-urlencoded";
    }
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    const response = await fetchImpl(url, { method, headers, body });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new StripeError(response.status, json);
    return json;
  };
}

/**
 * Verify a Stripe-Signature header: t=<unix>,v1=<hex hmac of "t.payload">. Any v1 may match
 * (Stripe sends two while a secret is being rolled). Rejects timestamps outside the tolerance.
 */
export async function verifyStripeSignature(payload, header, secret, { toleranceSec = 300, nowSec = Math.floor(Date.now() / 1000) } = {}) {
  if (!payload || !header || !secret) return false;
  const parts = header.split(",").map((part) => part.trim().split("="));
  const t = Number(parts.find(([key]) => key === "t")?.[1]);
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!Number.isFinite(t) || !signatures.length) return false;
  if (Math.abs(nowSec - t) > toleranceSec) return false;
  const expected = await hmacHex(secret, `${t}.${payload}`);
  return signatures.some((signature) => safeEqual(signature, expected));
}

/** Builds a header exactly like Stripe does. Used by tests and the local webhook replay script. */
export async function signStripePayload(payload, secret, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${await hmacHex(secret, `${t}.${payload}`)}`;
}

function portalParams(monthly, annual) {
  return {
    business_profile: { headline: "Manage or cancel your TradeHax AI Pro membership.", privacy_policy_url: `${SITE}/legal/privacy/`, terms_of_service_url: `${SITE}/legal/terms/` },
    default_return_url: `${SITE}/account/`,
    features: {
      customer_update: { enabled: true, allowed_updates: ["email"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end", proration_behavior: "none", cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "unused", "switched_service", "other"] } },
      subscription_update: { enabled: true, default_allowed_updates: ["price"], proration_behavior: "create_prorations", products: [{ product: PRODUCT_ID, prices: [monthly, annual] }] },
    },
    metadata: { app: "tradehax" },
  };
}

/**
 * Idempotent: product `tradehax_pro`, prices by lookup key (tradehax_pro_monthly $29,
 * tradehax_pro_annual $249) and a tagged Customer Portal configuration. Safe to run any number
 * of times; it only creates what is missing.
 */
export async function ensureCatalog(call, log = () => {}) {
  try {
    await call("GET", `/v1/products/${PRODUCT_ID}`);
  } catch (error) {
    if (error.status !== 404) throw error;
    await call("POST", "/v1/products", { id: PRODUCT_ID, name: "TradeHax AI Pro", description: "Live alert tape, Smart Money Score filters, full gamma tools, unlimited AI Analyst, watchlist notifications, no ads.", metadata: { app: "tradehax" } }, `product-${PRODUCT_ID}`);
    log("created product tradehax_pro");
  }
  const lookupKeys = [PRICES.month.lookupKey, PRICES.year.lookupKey];
  const found = await call("GET", "/v1/prices", { lookup_keys: lookupKeys, active: true, limit: 10 });
  const byKey = Object.fromEntries((found.data ?? []).map((price) => [price.lookup_key, price.id]));
  for (const [interval, spec] of Object.entries(PRICES)) {
    if (byKey[spec.lookupKey]) continue;
    const price = await call("POST", "/v1/prices", { product: PRODUCT_ID, currency: "usd", unit_amount: spec.amount, recurring: { interval }, lookup_key: spec.lookupKey, nickname: `Pro ${spec.label}`, metadata: { app: "tradehax" } }, `price-${spec.lookupKey}-${spec.amount}`);
    byKey[spec.lookupKey] = price.id;
    log(`created price ${spec.lookupKey}`);
  }
  const monthly = byKey[PRICES.month.lookupKey];
  const annual = byKey[PRICES.year.lookupKey];
  const configs = await call("GET", "/v1/billing_portal/configurations", { active: true, limit: 100 });
  let portal = (configs.data ?? []).find((config) => config.metadata?.app === "tradehax")?.id;
  if (!portal) {
    portal = (await call("POST", "/v1/billing_portal/configurations", portalParams(monthly, annual))).id;
    log("created customer portal configuration");
  }
  return { monthly, annual, portal };
}

/** Checkout Session parameters: subscription, card required up front, clear terms. Trial length from TRIAL_DAYS. */
export function checkoutParams({ price, interval, trial, customerId, email, userId, site = SITE }) {
  const amount = interval === "year" ? "$249/year" : "$29/month";
  const terms = trial
    ? `Free for ${TRIAL_DAYS} days, then ${amount} until you cancel. You will not be charged if you cancel before the trial ends. Cancel anytime online at tradehaxai.tech/account. Not investment advice. By starting you agree to the Terms (tradehaxai.tech/legal/terms) and Refund policy (tradehaxai.tech/legal/refunds).`
    : `${amount}, billed today and on each renewal until you cancel. Cancel anytime online at tradehaxai.tech/account. Not investment advice. By subscribing you agree to the Terms (tradehaxai.tech/legal/terms) and Refund policy (tradehaxai.tech/legal/refunds).`;
  return {
    mode: "subscription",
    line_items: [{ price, quantity: 1 }],
    payment_method_collection: "always",
    allow_promotion_codes: "true",
    ...(customerId ? { customer: customerId } : email ? { customer_email: email } : {}),
    ...(userId ? { client_reference_id: userId } : {}),
    subscription_data: {
      ...(trial ? { trial_period_days: TRIAL_DAYS, trial_settings: { end_behavior: { missing_payment_method: "cancel" } } } : {}),
      metadata: { app: "tradehax", ...(userId ? { user_id: userId } : {}) },
    },
    custom_text: { submit: { message: terms } },
    success_url: `${site}/account/?checkout={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/plans/?canceled=1`,
    metadata: { app: "tradehax" },
  };
}
