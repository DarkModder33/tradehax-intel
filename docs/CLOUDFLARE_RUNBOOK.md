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
- Account D1 has the account/subscription/session and ai_usage schema. The optional Schwab OAuth tables were missing at the start of the audit. The reviewed additive schema has now been applied and verified in production, without modifying existing account records. The API checks table presence for status and unlink; other calls require configuration. Live orders must remain disabled until separately authorized and tested.
- Resend API key is missing from the account Worker; password login remains available, email login remains disabled until an authorized sender and key are configured. Never share secret values in chat, source or logs.
- The separate Hyperborea site is a Worker static-assets deployment on tradehax.net and www.tradehax.net (not Pages). Its separate lead-intake Worker and database are connected at https://intake.tradehax.net, with a generated rate-limit secret. The health endpoint returns 503 while delivery is unverified; both the public form and Cron remain disconnected. Verify provider credentials and delivery before switching the customer quote form. See Hyperborea PR #4. Keep Zoho MX and mail DNS untouched.

## Verified production release — December 23, 2026

GitHub PR #5 merged at `bc63dda31dff68b4903b00a0a8d340d216d21b7b`; the merged tree matched the tested tree. Both the pull-request action and production Pages action completed successfully, with lint, 334 application tests, offline Worker tests, static export and deploy. Existing Cloudflare secrets and schedules were preserved. All five versions below were verified at 100% traffic:

| Worker | Version ID | Live smoke test |
|---|---|---|
| tradehax-quote | cf806e93-22a9-4a88-b62b-7affa655e364 | Equity and crypto quotes, session, delayed options expiration and chain HTTP 200; broker instrument HTTP 503 (authorization unavailable) |
| tradehax-signal | 7264ef3c-5542-4405-9c9e-2937ffdc6836 | Health and QQQ desk HTTP 200, residual availability reported |
| tradehax-api | 04084fa9-10b3-410a-8294-e3227eecc918 | Config and signed-out session HTTP 200; unauthenticated broker access HTTP 401 |
| tradehax-ai | cac59615-c456-4745-b2c9-c516e8155d24 | Health HTTP 200; one genuine inference HTTP 200, quota remaining 4 of 5 |
| tradehax-cron | 5053d8c0-5b88-44e7-beeb-de9f941f4ae1 | Health HTTP 200, GitHub token configured, original schedules unchanged; no manual workflow dispatch |

TradeHaxAI apex and status page, and TradeHax.net home page, all returned HTTP 200. No real trades, payments, customer submissions or emailed leads were performed. The provider keys remain unresolved: Schwab HTTP 401, Polygon HTTP 403, Resend not configured. Do not remove rate limits, enable financial order submission, or connect the lead form to a non-ready endpoint. Browser Integrity Check remains active.
