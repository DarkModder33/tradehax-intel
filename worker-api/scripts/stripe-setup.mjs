#!/usr/bin/env node
// Idempotent Stripe setup for TradeHax Pro. Safe to run any number of times.
//   STRIPE_SECRET_KEY=sk_test_... node worker-api/scripts/stripe-setup.mjs [--webhook] [--secret-out FILE]
// Creates (only if missing): product `tradehax_pro`, prices `tradehax_pro_monthly` ($29/mo) and
// `tradehax_pro_annual` ($249/yr) by lookup key, and a Customer Portal configuration (cancel at
// period end, switch plans, update card, invoices). With --webhook it also registers
// https://tradehax-api.mike-flaherty.workers.dev/v1/stripe/webhook for the handled events and
// writes the signing secret (whsec_...) to --secret-out (mode 600). Secrets are never printed.
// The key is read from the environment so it never lands in shell history or the repo.
import { writeFileSync } from "node:fs";
import { ensureCatalog, stripeClient } from "../src/stripe.js";
import { HANDLED_EVENTS } from "../src/webhook.js";

const WEBHOOK_URL = process.env.WEBHOOK_URL ?? "https://tradehax-api.mike-flaherty.workers.dev/v1/stripe/webhook";
const key = process.env.STRIPE_SECRET_KEY;
if (!key || !/^(sk|rk)_(test|live)_/.test(key)) {
  console.error("Set STRIPE_SECRET_KEY to a Stripe secret key (sk_test_... for test mode).");
  process.exit(1);
}
const mode = key.includes("_live_") ? "LIVE" : "test";
const call = stripeClient(key);
const catalog = await ensureCatalog(call, (line) => console.log(`  ${line}`));
console.log(`Stripe ${mode} mode ready:`);
console.log(`  STRIPE_PRICE_MONTHLY=${catalog.monthly}`);
console.log(`  STRIPE_PRICE_ANNUAL=${catalog.annual}`);
console.log(`  STRIPE_PORTAL_CONFIG=${catalog.portal}`);
console.log("  (The Worker also finds these by lookup key, so setting them is optional.)");

if (process.argv.includes("--webhook")) {
  const existing = (await call("GET", "/v1/webhook_endpoints", { limit: 100 })).data.find((endpoint) => endpoint.url === WEBHOOK_URL);
  if (existing) {
    const missing = HANDLED_EVENTS.filter((event) => !existing.enabled_events.includes(event) && !existing.enabled_events.includes("*"));
    if (missing.length) await call("POST", `/v1/webhook_endpoints/${existing.id}`, { enabled_events: HANDLED_EVENTS });
    console.log(`Webhook already registered (${existing.id})${missing.length ? `; added ${missing.join(", ")}` : ""}. Its secret is in the Stripe dashboard (Developers → Webhooks → reveal).`);
  } else {
    const created = await call("POST", "/v1/webhook_endpoints", { url: WEBHOOK_URL, enabled_events: HANDLED_EVENTS, description: "TradeHax Pro entitlements", metadata: { app: "tradehax" } });
    const at = process.argv[process.argv.indexOf("--secret-out") + 1];
    if (process.argv.includes("--secret-out") && at) {
      writeFileSync(at, created.secret, { mode: 0o600 });
      console.log(`Webhook registered (${created.id}). Signing secret written to ${at} (not printed).`);
    } else console.log(`Webhook registered (${created.id}). Copy its signing secret from the Stripe dashboard; it was not printed.`);
  }
}
