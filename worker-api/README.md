# tradehax-api: accounts, Pro entitlements and Stripe billing

Cloudflare Worker `tradehax-api` (free plan) at `https://tradehax-api.mike-flaherty.workers.dev`,
D1 database `tradehax-accounts` (`01518679-f1e2-4160-bfcb-d324b9d7d7a8`). Deployed Nov 30, 2026.
Billing is **off** until two secrets are set; the site then shows "Checkout opens soon" and
everything free keeps working.

## How it works

- **Checkout:** `/plans/` → `POST /v1/checkout {interval}` → Stripe Checkout (subscription mode,
  7-day trial, card always collected, `trial_settings.end_behavior.missing_payment_method=cancel`,
  terms + first charge date in the submit text). Returning customers who already had a trial are
  billed immediately and the page says so. Prices are found by lookup key
  (`tradehax_pro_monthly` $29, `tradehax_pro_annual` $249); product, prices and the Customer
  Portal configuration are created on first use if missing (`ensureCatalog`, idempotent).
- **Sign-in:** Checkout returns to `/account/?checkout={CHECKOUT_SESSION_ID}`; the Worker verifies
  the session with Stripe (complete, subscription, < 24 h old) and issues a 30-day HS256 session
  token (`SESSION_SECRET`), kept in `localStorage` and sent as `Authorization: Bearer`. Other
  devices: Account → "Sign in on another device" makes a one-time 15-minute link. Email magic links
  switch on with `RESEND_API_KEY` (Cloudflare Email Sending to any address needs Workers Paid).
  "Sign out everywhere" bumps `users.session_version`.
- **Entitlements:** Pro = a subscription in `trialing`, `active` or `past_due` (Stripe's retry
  window) that hasn't ended. Logic in `src/entitlements.js`, shared with `tradehax-ai`.
- **Webhooks** (`POST /v1/stripe/webhook`, signature-verified, 5-minute tolerance): 
  `checkout.session.completed`, `customer.subscription.{created,updated,deleted,trial_will_end,paused,resumed}`,
  `invoice.payment_failed`, `invoice.paid`. Each event id is applied once (`stripe_events`), and an
  older event never overwrites newer subscription state (`event_created` guard). Processing errors
  return 500 so Stripe retries.
- **Portal:** `POST /v1/portal` → Stripe Customer Portal (cancel at period end, switch monthly ↔
  annual, update card, invoices). Signed-out members can use Stripe's portal login link
  (`STRIPE_PORTAL_LOGIN_URL`) or the Manage subscription link in Stripe receipts.
- **AI cap:** `tradehax-ai` reads the same token + D1: free visitors 5 answers per UTC day (hashed
  IP, `ai_usage` table), Pro a fair-use 200. The last 60 of the 300 daily model answers are kept for Pro.
- **CORS:** `https://tradehaxai.tech` and `www` only (`DEV_ORIGINS` adds more for testing).

## Bindings, secrets, vars

| Name | Kind | Status |
|---|---|---|
| `DB` | D1 `tradehax-accounts` | ✅ (also bound to `tradehax-ai`) |
| `LIMITER` | rate limit 20/min per IP (`namespace_id` 3302) | ✅ |
| `SESSION_SECRET` | secret, shared with `tradehax-ai` | ✅ generated inside Cloudflare, never printed |
| `STRIPE_SECRET_KEY` | secret | ❌ Mike |
| `STRIPE_WEBHOOK_SECRET` | secret | ❌ Mike |
| `RESEND_API_KEY` | secret, optional (email sign-in links + our own trial-ending email) | ❌ optional |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_PORTAL_CONFIG` | vars, optional overrides | unset (lookup by key) |
| `STRIPE_PORTAL_LOGIN_URL` | var, optional (Stripe portal login link shown to signed-out members) | unset |
| `EMAIL_FROM`, `SITE_URL`, `DEV_ORIGINS` | vars, optional | unset |

## Schwab account and order access

The quote Worker uses a market-data token only. Account balances, positions, order history and
order placement use the separate Schwab Trader API through this authenticated API Worker; Schwab
credentials and tokens never go to the browser. OAuth tokens are AES-GCM encrypted in D1 per
signed-in TradeHax account. OAuth state and order approvals are one-time and expire after 10 and
2 minutes, respectively.

Configure these on `tradehax-api` (never commit or paste secrets into chat):

| Name | Kind | Purpose |
|---|---|---|
| `SCHWAB_APP_KEY` | secret | Schwab app key with Trader API approval |
| `SCHWAB_APP_SECRET` | secret | Matching Schwab app secret |
| `SCHWAB_REDIRECT_URI` | var | Exact registered callback, e.g. `https://tradehax-api.mike-flaherty.workers.dev/v1/schwab/callback` |
| `SCHWAB_TOKEN_ENCRYPTION_KEY` | secret | 32 random bytes, base64url encoded; use a key separate from `SESSION_SECRET` |
| `SCHWAB_TRADING_ENABLED` | var | Must be exactly `true` to enable order previews/submission; leave unset until verified |
| `SCHWAB_MAX_ORDER_QUANTITY` | var | Optional; default 1, hard maximum 100 |
| `SCHWAB_MAX_ORDER_NOTIONAL` | var | Optional estimated premium limit per order; default $500 |

Register the callback URI exactly in Schwab's developer portal and ensure the app has the Trader
API product/access approved. The OAuth flow requests the `api` scope and needs user consent; a
market-data-only app/token is not sufficient. Generate the encryption key locally with
`node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64url"))'`. If Schwab
returns `401 Client not authorized`, check the app's Trader API approval, key/secret pair and exact
redirect URI, then disconnect/reconnect to obtain a fresh Trader API authorization. Do not copy the
401 response's request ID into secrets or treat the existing market data token as an account token.

Authenticated routes: `POST /v1/schwab/connect` returns the Schwab authorization URL;
`GET /v1/schwab/callback` receives the registered redirect; `GET /v1/schwab/status`,
`GET /v1/schwab/accounts` (account numbers, balances and positions),
`GET /v1/schwab/orders?accountHash=…&from=…&to=…`, and `POST /v1/schwab/disconnect`.
The signed-in `/account/` page consumes those endpoints to display balances, positions and recent
orders and to submit manually reviewed orders.
Order flow is deliberately opt-in and limited to single-leg long options: preview with
`POST /v1/schwab/orders/preview` using `{accountHash, symbol, instruction, quantity, limitPrice}`,
then submit the returned one-time `approvalToken` to `POST /v1/schwab/orders`. Only
`BUY_TO_OPEN` and `SELL_TO_CLOSE`, DAY limit orders are supported. Live execution stays disabled
until `SCHWAB_TRADING_ENABLED=true`; no unattended strategy or automated scalp bot is present in
this repository.

## Turning billing on (Mike, about 15 minutes, test mode first)

1. Create a Stripe account at https://dashboard.stripe.com/register and stay in **Test mode**
   (sandbox) for now.
2. **Settings → Business → Public details:** name `TradeHax AI`, website `https://tradehaxai.tech`,
   support email `support@tradehaxai.tech`.
3. **Settings → Billing → Subscriptions and emails:** turn on *Send a reminder email 7 days before a
   free trial ends* (for a 7-day trial Stripe sends it when the trial starts), receipts for
   successful payments, failed-payment emails, and set both payment-method updates and
   subscription management to the **Stripe-hosted customer portal**.
4. **Settings → Billing → Customer portal:** click *Activate* for the login link and copy it (for
   `STRIPE_PORTAL_LOGIN_URL`). The Worker creates its own portal configuration through the API.
5. **Developers → API keys:** copy the **Secret key** (`sk_test_…`). In Cloudflare: **Workers &
   Pages → tradehax-api → Settings → Variables and Secrets → Add → Secret**, name
   `STRIPE_SECRET_KEY`, paste, Deploy.
6. **Developers → Webhooks → Add endpoint:** URL
   `https://tradehax-api.mike-flaherty.workers.dev/v1/stripe/webhook`, events:
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `customer.subscription.trial_will_end`,
   `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.payment_failed`,
   `invoice.paid`. Reveal the **Signing secret** (`whsec_…`) and add it to `tradehax-api` as the
   secret `STRIPE_WEBHOOK_SECRET`. (Or run `STRIPE_SECRET_KEY=… node worker-api/scripts/stripe-setup.mjs --webhook --secret-out /tmp/whsec`.)
7. Check `https://tradehax-api.mike-flaherty.workers.dev/health` shows `"billing":true`, then buy a
   trial on https://tradehaxai.tech/plans/ with test card `4242 4242 4242 4242`, any future date,
   any CVC. You should land on `/account/` as Pro, see no ads, and be able to cancel from Manage billing.
8. **Go live:** activate the Stripe account (business and bank details), switch the dashboard to
   live mode, and repeat steps 3–6 with the live secret key and a live webhook endpoint. Replace
   both Cloudflare secrets. Live and test data never mix.

Never paste keys into chat or commit them. The bot can set them from a secure form through the
Cloudflare connector instead of step 5–6's dashboard clicks.

## Develop and deploy

- Tests: `npx vitest run worker-api` (entitlements, session tokens, Stripe signature, webhook
  lifecycle on a real SQLite D1 shim, API flow with fake Stripe and Schwab services) and `node worker-ai/test.mjs`.
- Schema: `src/schema.sql` (idempotent). Apply through the Cloudflare D1 query API or
  `npx wrangler d1 execute tradehax-accounts --remote --file worker-api/src/schema.sql`.
- Deploy both Workers: `node worker-api/scripts/deploy-payload.mjs /workspace/tradehax-deploy/deploy.js`,
  then run that file through the Cloudflare MCP `execute` tool (`code: "$file:…"`). Secrets are
  kept (`keep_bindings`). `npx wrangler deploy` in `worker-api/` works with a token too.
