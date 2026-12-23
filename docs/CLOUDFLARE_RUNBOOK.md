# Production Cloudflare reconciliation (2026-12-23)

The apex tradehaxai.tech remains GitHub Pages. Cloudflare owns DNS and the first-party Worker domains api.tradehaxai.tech (tradehax-api) and signals.tradehaxai.tech (tradehax-signal). The zone had a dynamic redirect rule matching every proxied host. It now matches only www.tradehaxai.tech and preserves path and query. Do not reintroduce an unconditional redirect. Browser Integrity Check remains on.

| Worker | Source | Required live bindings |
|---|---|---|
| tradehax-api | worker-api/src/index.js | accounts D1 (DB), LIMITER, SESSION_SECRET, Stripe keys |
| tradehax-ai | worker-ai/index.js | same accounts D1 (DB), AI, LIMITER, USAGE KV (legacy migration), shared SESSION_SECRET |
| tradehax-quote | worker-quote/index.js | LIMITER (60/minute per IP), optional SCHWAB_ACCESS_TOKEN, POLYGON_API_KEY; existing Massive storage keys remain untouched |
| tradehax-signal | worker-signal/index.js | none |
| tradehax-cron | worker-cron/index.js | GH_TOKEN; optional DISCORD_WEBHOOK_URL |

## Validate and deploy
- Keep GitHub Pages lint, tests, offline Worker tests and static export green. Never deploy old quote or signal source: the live crypto routes and aligned-market-data changes were previously missing from GitHub.
- Run npm run test:workers and npm test; Worker tests use mocks or local SQLite, never paid inference, live brokerage or payment transactions.
- Use Cloudflare versions / deployments to upload an exact reviewed source version, preserve every existing binding and secret, verify version metadata, then activate. Record the previous version ID and verify health and source-specific endpoint contracts afterward. Roll back the version if a regression is found. Cloudflare rollback does not undo database mutations. For AI, use a 100% cutover (never split traffic with the old KV-only global counter); use a safe rules-only release for a same-day AI rollback rather than returning to the old global counter. Legacy KV is eventually consistent.
- The AI quota migration reconciles today's legacy KV usage counter into D1 using a monotonic watermark and atomically reserves both global and individual quotas before inference. D1 failure means rules-based fallback, not unmetered model usage. Failed model attempts count toward the quota.

## Credential gaps
- Schwab's static market-data access token returned 401. The separately created SCHWAB_TOKENS namespace had no keys and was not bound; no refresh credentials can be recovered by inspection. Renew authorization in the approved developer application and configure secret bindings securely. Do not enable trading while testing market data.
- Polygon returned 403; verify the Massive/Polygon account, subscription/entitlement, and key. Quote and crypto responses retain provider attribution; fallback option chains are explicitly delayed, use decimal IV, and reject unsupported strike modes. A session uses validated same-day provider trading periods or reports unavailable.
- Account D1 has the account/subscription/session and ai_usage schema. The optional Schwab OAuth tables are absent in production. The API checks table presence for status and unlink; other calls require configuration. Apply the reviewed additive OAuth schema when connecting an authorized app. Live orders must remain disabled until separately authorized and tested.
- Resend API key is missing from the account Worker; password login remains available, email login remains disabled until an authorized sender and key are configured. Never share secret values in chat, source or logs.
- The separate Hyperborea site is a Worker static-assets deployment on tradehax.net and www.tradehax.net (not Pages). Its lead-intake database exists separately. Verify provider credentials and delivery before switching the customer quote form. Keep Zoho MX and mail DNS untouched.
