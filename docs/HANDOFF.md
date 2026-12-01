# TradeHax AI (formerly TradeHax Intel): Handoff Guide

_Last updated Monday, November 30, 2026, about 11 PM ET (README rewrite; §3 secrets/variables and §7 tasks re-checked with `gh`, the live site and the Workers' `/health`). Monetization: §9; launch build: §8. Sections 1, 2, 4–6 were last fully re-checked on November 23, 2026, 3:30 PM ET. Written for whoever picks this repo up next, whether another Grok Bot, a coding agent, or a human developer. Every statement here was checked against the code, `gh`, the Heroku API, or the live site on that date._

**Owner:** Mike (Michael O'Flaherty). GitHub `DarkModder33` (deploy repo) and `irishmikeflaherty` (Origin repo).
**Goal:** a competitor to Unusual Whales at https://tradehaxai.tech that publishes market stories automatically, ranks in search, and drives traffic through social. Since Nov 30 it is **freemium**: a free tier with ads and **Pro at $29/mo or $249/yr with a 7-day card-required trial** (§9). **Hard constraint: infrastructure stays on free tiers** (the only cost is Stripe's per-payment fee). Mike has the GitHub Student Developer Pack.

---

## 1. Two-repo setup and merge rules

| Repo | Role | Who writes |
|---|---|---|
| **Origin:** `irishmikeflaherty/tradehax-intel` (Cursor Origin) | **Source of truth for features.** | The Origin cloud coding agent `bc-60393dc8-0d94-5b27-a6e4-8c9b9ec51beb` builds each spec item as its own commit with tests. |
| **GitHub:** `DarkModder33/tradehax-intel` | **Deploy mirror.** Pages, Actions, secrets, and the `data` branch live here. | The mirror agent `bc-1cfe7693-e79f-568e-86ca-69a7a8235d9c` merges Origin `main` into GitHub `main`, plus small GitHub-only fixes. |

**Merge rules**

1. Merge Origin `main` into GitHub `main` with a **normal merge commit** titled `Merge Origin main <sha> into GitHub main.` Never force-push and never rebase GitHub `main`. Origin SHAs are kept as-is in GitHub history.
2. **Keep the GitHub-only fixes.** On a conflict, keep GitHub's side for workflows and for anything listed below, unless Origin has deliberately taken that fix over.
3. After each merge, watch the Pages run (`gh run list -R DarkModder33/tradehax-intel`) and check the live site. From the box, use the `--resolve` trick in §6.
4. If the merge touched `worker/`, redeploy the worker (§4).

**Commits that exist only on GitHub** (Co-authored-by DarkModder33):

| SHA | Why | Status in Origin |
|---|---|---|
| 9beaa73 | Re-ran Pages after switching the Pages source to GitHub Actions | n/a |
| 0384279 | Tailwind PostCSS plugin so the export resolves `tw-animate-css` | check on the next merge |
| cffa924 | pop-out trailing slash on Pages | superseded by Origin a91d47f (`next.config.mjs`) |
| d040c49 | `data.yml` falls back to the Heroku worker URL when `vars.WORKER_URL` is unset | GitHub-only |
| 9a822b6 | static export hung on the chart and the chain worker (client chart loader, `cboe-parse.ts`) | Origin did similar work in 325770b |
| 338bfe5 | keep the generated chain worker in `out/` from being typechecked (tsconfig) | GitHub-only |
| 6061596 | Pages lint fixes (contract-detail state, PostCSS named export) | GitHub-only |
| b10984d | `social.yml` dispatch workflow (dry_run, cap, platforms) and `SOCIAL_PLATFORMS` in `post.mjs` | **needs backport** |
| **778595c** | **Ledger persisted on the `data` branch:** new `scripts/social/seed-ledger.mjs`, `social.yml` gets `permissions: contents: write` and a "Persist ledger" step with rebase retries, `data.yml` runs seed-ledger before post, and checkout/setup-node move to **v7** in all three workflows | **needs backport** |

> **Open task:** backport b10984d and 778595c into Origin through `bc-60393dc8`, so the next mirror merge does not conflict with them or drop them.

---

## 2. Where state lives

| State | Location |
|---|---|
| Code | GitHub `main` (deploys) and Origin `main` (features) |
| Precomputed datasets | Orphan branch **`data`**, folder `data/`: `ats, calendar, congress, earnings-moves, etf-flows, flow-history, ftd, insiders, institutions, iv, iv-history, macro, manifest, oi-change, oi-snapshot, screener, shorts, seasonality, universe, social-posted` (`.json`), plus `news/stories.json` once a data run has generated news. `/data` is gitignored on `main`. Workflows use `git add -f`. |
| Seed datasets for local dev | `public/data/*.json` on `main` |
| News | `data` branch `data/news/stories.json`. If that file is missing, the build falls back to `content/news/stories.json` on `main` (9 seed stories generated Nov 23). |
| Social ledger | `data` branch `data/social-posted.json`, in the form `{ posted: { "<storyId>": ["discord","telegram",...] }, updatedAt }` |
| Live flow state | In memory on the Heroku dyno. It is warmed from `/data/flow-history.json` on boot (F14). |
| Browser user state | `localStorage` and IndexedDB: watchlists, alerts, portfolio, workspace layouts, chain cache |
| Built site | GitHub Pages (Actions source), custom domain `tradehaxai.tech`, HTTPS enforced |
| Specs and research (box only) | `/workspace/tradehax-uw-parity-spec.md` (P0–P6 parity map), `/workspace/tradehax-next-batch-spec.md` (Batch A, Batch B, F1–F16), `/workspace/tradehax-engine-research.md` |

---

## 3. Secrets and environment

**Names only. Never commit or paste values.** GitHub secrets and variables re-checked with `gh secret list` / `gh variable list` on 2026-11-30, 11 PM ET; Heroku config-var names on 2026-11-23. The AdSense client and slot ids below are public (they appear in `ads.txt` and the page HTML).

### GitHub Actions secrets (`DarkModder33/tradehax-intel`)

| Name | Status | Used by |
|---|---|---|
| `ALPACA_KEY_ID` | ✅ set (updated 2026-11-23 2:51 PM ET) | data.yml (option-chain fallback, technicals) |
| `ALPACA_SECRET` | ✅ set (updated 2026-11-23 2:51 PM ET) | data.yml |
| `DISCORD_WEBHOOK_URL` | ✅ set (2026-11-23 1:28 PM ET) | data.yml, social.yml |
| `TELEGRAM_BOT_TOKEN` | ✅ set (2026-11-23 2:51 PM ET), bot **@hackavellibot** | data.yml, social.yml |
| `TELEGRAM_CHAT_ID` | ✅ set (2026-11-23 3:03 PM ET), the channel's **numeric** id | data.yml, social.yml |
| `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` | ❌ unset | X adapter. It needs all four: OAuth 1.0a user context with Read and Write permissions. |
| `SEC_USER_AGENT` | ❌ unset (falls back to a default UA) | SEC EDGAR jobs. SEC wants a real contact. |
| `FINNHUB_KEY`, `FRED_KEY` | ❌ unset (optional) | data.yml (macro uses the public FRED CSV without a key) |
| `WORKER_PUBLISH_TOKEN` | ❌ unset on GitHub (it **is** set on Heroku) | data.yml → worker |

### GitHub Actions variables

Two are set (the AdSense ids); every other workflow default applies:

| Name | Status / default when unset |
|---|---|
| `WORKER_URL` | `https://tradehax-intel-worker-bf2f623ce81a.herokuapp.com` |
| `PAGES_BASE_PATH` | `''` (root domain) |
| `SOCIAL_AUTOPOST` / `SOCIAL_DRYRUN` / `SOCIAL_CAP` | `1` / `0` / `8` |
| `NEXT_PUBLIC_ADSENSE_CLIENT` | ✅ set 2026-11-30 7:47 PM ET: `ca-pub-4900992244010733`. Live: `/ads.txt` and the loader are served (§8.3) |
| `NEXT_PUBLIC_ADSENSE_SLOT` | ✅ set 2026-11-30 8:03 PM ET: `3945421659` (used for all three article slots) |
| `NEXT_PUBLIC_ADSENSE_SLOT_INARTICLE`, `_MID`, `_END` | ❌ unset (optional per-placement slot ids; each falls back to `NEXT_PUBLIC_ADSENSE_SLOT`) |
| `AI_URL` | `https://tradehax-ai.mike-flaherty.workers.dev` (the AI Analyst Worker, §8.4) |
| `NEXT_PUBLIC_NEWSLETTER_URL` | ❌ unset, so there is no newsletter form |
| `NEXT_PUBLIC_GSC_VERIFICATION` | ❌ unset, so there is no Search Console meta tag |

`INDEXNOW` is not a secret or a variable. `data.yml` sets `INDEXNOW: "1"` inline, so IndexNow pings are **on** for data runs. The key is public by design: `a7c3e91b4d2f48e0a1b6c5d4e3f2a190`, served at `/a7c3e91b4d2f48e0a1b6c5d4e3f2a190.txt`. `BUDGET_STRICT` is unset, so the budget only warns.

### Heroku `tradehax-intel-worker` (web, **Basic** dyno ×1)

| Name | Status |
|---|---|
| `ALPACA_KEY_ID`, `ALPACA_SECRET`, `ALLOWED_ORIGIN`, `NODE_ENV`, `WORKER_PUBLISH_TOKEN` | ✅ set |
| `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`, `CF_ACCOUNT_ID`, `CF_KV_NAMESPACE_ID`, `CF_API_TOKEN` | ❌ unset. `/v1/push/key` reports push as "coming soon". All six are needed. |
| Tuning (`UNIVERSE`, `CHAIN_POLL_SEC`, …) | unset, so defaults apply (51-symbol universe) |

`ALLOWED_ORIGIN` should stay `https://tradehaxai.tech,https://www.tradehaxai.tech,https://darkmodder33.github.io`.

### Cloudflare Workers (account subdomain `mike-flaherty.workers.dev`)

| Worker | Secrets / bindings | Status |
|---|---|---|
| `tradehax-api` | `SESSION_SECRET` | ✅ set (generated inside Cloudflare, shared with `tradehax-ai`) |
| | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | ❌ unset, so billing is off (`/health` reports `billing:false`). Task 19 |
| | `RESEND_API_KEY`, `EMAIL_FROM` | ❌ unset (optional, task 21) |
| | `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_PORTAL_CONFIG`, `STRIPE_PORTAL_LOGIN_URL`, `SITE_URL`, `DEV_ORIGINS` | optional overrides; defaults apply |
| | bindings `DB` (D1 `tradehax-accounts`), `LIMITER` | ✅ |
| `tradehax-ai` | `SESSION_SECRET`; bindings `AI`, `LIMITER`, `USAGE` (KV), `DB` | ✅ |
| `tradehax-cron` | `GH_TOKEN` | ✅ |
| `tradehax-quote` | none (keyless Nasdaq + Yahoo, 20 s edge cache, CORS to the site, covered tickers only) | ✅ live quotes incl. pre-market/after-hours for ticker headlines, `/tickers/`, watch cards. Deploy: `node worker-quote/deploy-payload.mjs /workspace/tradehax-deploy/deploy-quote.js` → Cloudflare MCP `execute` with `code: "$file:…"`. Health: `/health?probe=1`. Tests: `node worker-quote/test.mjs`. Site override: `NEXT_PUBLIC_QUOTE_URL` (`off` = static prices only) |

### Box-only (the Grok Bot box, not the repo)

- `HEROKU_API_KEY` was in the box shell environment on Nov 23 and is used by `worker/deploy-heroku.sh`. Never echo it. **On Nov 30 the box was replaced mid-session and the variable was no longer set**, so the worker redeploy in §8 is pending until Mike puts it back.
- `/workspace/.tg/token` holds a copy of the Telegram bot token (mode 600). It was already pushed to GitHub secrets.
- `gh` CLI (`/usr/local/bin/gh`) is logged in as DarkModder33 with `repo` and `workflow` scopes, through the device flow.
- GitHub MCP (`user-GitHub-xai`) can dispatch workflows and read runs and logs, but it **cannot write secrets**. Use `gh secret set NAME -R DarkModder33/tradehax-intel < file`.

---

## 4. Runbooks

**Redeploy the worker** (after any `worker/` or shared `src/lib` change):

```bash
cd /workspace/tradehax-gh && git fetch -q && git reset -q --hard origin/main \
  && (cd worker && npm i esbuild --no-save) \
  && bash worker/deploy-heroku.sh tradehax-intel-worker
```

`reset --hard` wipes the `--no-save` esbuild install, so reinstall it **every time**. The script prints a build id and an output stream URL. Afterwards, check `curl -s https://tradehax-intel-worker-bf2f623ce81a.herokuapp.com/health`. Expect `"ok":true`, `"alpaca":true`, and `universeSize` 51.

**Refresh data and news now:** `gh workflow run data.yml -R DarkModder33/tradehax-intel`. When it succeeds, it starts the Pages deploy.

**Post to social by hand:**
```bash
gh workflow run social.yml -R DarkModder33/tradehax-intel -f dry_run=1 -f cap=1 -f platforms=discord,telegram   # preview
gh workflow run social.yml -R DarkModder33/tradehax-intel -f dry_run=0 -f cap=1 -f platforms=telegram           # real
```
Logs show `social skip <net> <id>: already in ledger` for stories that were already sent.

**Add or rotate a secret:** `gh secret set NAME -R DarkModder33/tradehax-intel` (it reads from stdin, so pipe from a file and do not paste the value into chat).

---

## 5. Social channels

**Standing permission (from Mike):** auto-post **every TradeHax story** to **X, Telegram, and Discord** without asking. It covers only TradeHax stories and only those three platforms.

| Channel | Status | Details |
|---|---|---|
| Discord | ✅ live | Webhook in `DISCORD_WEBHOOK_URL`. First post: the "SECTORS rotation 2026-11-16" story on Nov 23, through social.yml on b10984d. Seeded into the ledger by `seed-ledger.mjs`. |
| Telegram | ✅ live | Channel **"Intel"**, public link **`t.me/tradehsxintel`**. That spelling is a typo, and Mike may rename it to `tradehaxintel`. Posting uses the **numeric chat id**, so a rename does not break anything. Bot **@hackavellibot** (display name "tradehax") is a channel admin with Post Messages. **First post verified Nov 23, 2026, about 3:07 PM ET, in run 45255968344.** |
| X | ⏳ waiting on keys | Adapter is built (`post.mjs`, API v2 `POST /2/tweets`, OAuth 1.0a, $CASHTAG plus link, under 270 characters). It needs the four `X_*` secrets from the X developer portal. Check the free-tier posting limits. |
| Bluesky, Mastodon | stubbed | — |

The ledger (`data/social-posted.json`) records the networks posted per story id. Since 647d0dc it also records `messages[storyId] = {telegram, discord}` message ids. Discord is posted with `?wait=true` so the id comes back. To retract a post, delete it by that id.

---

## 6. Known gotchas

1. **The box can't resolve tradehaxai.tech normally** (DNS returns a fake IP). Test with `curl --resolve tradehaxai.tech:443:185.199.108.153 https://tradehaxai.tech/`. Pages IPs are 185.199.108–111.153. DNS is on Cloudflare (`amalia` and `rodrigo` nameservers): the apex has A records to GitHub Pages, and `www` is a CNAME to `darkmodder33.github.io`. The domain is registered at Namecheap. The box browser is **not** signed in to GitHub.
2. **`next.config` must stay `.mjs`.** `configure-pages` rewrites a `.ts` config and drops `trailingSlash` (a91d47f).
3. **Use `next build --webpack`.** Turbopack stalls on the production export (325770b). The chart page has to load its client chart through a client component (`chart-loader.tsx`), not `next/dynamic` with `ssr:false` in a server page.
4. **Bundle budget is 600 KB** and only warns, unless `BUDGET_STRICT=1`. An earlier 350 KB hard limit failed deploys, because Next's shared runtime alone is larger (93a7bbb).
5. **Lint runs in Pages CI** before the tests, so a lint error blocks the deploy (6061596).
6. **Cboe returns 403** to datacenter IPs at times. The fallback chain is Cboe with browser headers, then Alpaca indicative, then Yahoo (685db2c, `src/lib/sources/chain-feeds.ts`, `scripts/data/option-chain.mjs`).
7. **Alpaca bars:** ask for a padded start window with `sort=desc`. A "today only" window comes back empty before the open. `BRKB` must be sent as `BRK.B` (Alpaca) or `BRK-B` (Yahoo) (5a87a14).
8. **`data` is an orphan branch** that holds only `data/`. A `data`-branch push made with the default token does **not** trigger workflows, which is why `deploy.yml` listens for `workflow_run` on `data` (4ff014d).
9. **GitHub cron is unreliable** (fixed Nov 23 with odd-minute crons plus the Cloudflare Worker `tradehax-cron` in `worker-cron/`, which dispatches `data.yml` at :17/:47 when no run started in the last 25 minutes; its `GH_TOKEN` secret is the `gh` OAuth token and should be swapped for a fine-grained PAT scoped to this repo). Original note: About 19 weekday slots are configured (UTC `15 12`, `30 13`, and every 30 minutes from 14:00 to 21:30, plus `30 22`), but only 2–3 data runs a day actually fired (Nov 16–21). **As of Mon Nov 23, 3:15 PM ET, no scheduled data run had fired that day**, and the `data` branch does not yet contain `news/stories.json`. The site is showing the seed stories from `content/news/stories.json`, and `/news-sitemap.xml` is empty because none of them are under 48 hours old. If schedules stay quiet, dispatch `data.yml` by hand, or add an external trigger (for example a free Cloudflare Worker cron that calls `workflow_dispatch`).
10. **`scripts/data/run.mjs` ignores `--job`.** Every data run builds every dataset.
11. **Heroku** restarts dynos daily. The worker re-warms its history from the site's `flow-history.json`. Eco dynos sleep, so it stays on **Basic**.
12. **Dependabot Updates** runs fail (dynamic). This is harmless and unrelated to deploys.
13. **AGENTS.md** says this Next.js (16.4) has breaking changes. Read `node_modules/next/dist/docs/` before changing framework-level code.
14. **Data honesty rule:** never fabricate numbers. Every panel shows a DataBadge (source, as-of, delay), and inferred values carry an INFERRED chip.

---

## 8. Launch build (Nov 30, 2026)

Branch `feat/launch`, merged into `main` with a normal merge. Commits are GitHub-only and **need an Origin backport** (BUILD_LOG lists them in order).

### 8.1 What is where

| Feature | Code | Notes |
|---|---|---|
| Brand | `public/brand/*.svg`, `src/components/brand.tsx`, `scripts/news/og.mjs` | Guide: `docs/BRAND.md`. Share images are 1200×630 with the logo, generated in CI for every story (`public/news/og/*.png` is git-ignored except the seed images). |
| Smart Money Score | `src/lib/alerts/smart-money.ts` | 6 rules, 100 points, checklist on each card. Off-exchange prints are listed, not scored. |
| Alert filters | `src/components/alerts/feed.tsx` | All client-side, mirrored in the URL: `t, type, side, sector, cap, expiry, premium, score, sort`. |
| Off-exchange alerts | `offexAlerts` in `src/lib/alerts/feed.ts`, fed by `/v1/offex` in `scripts/alerts/generate.mjs` | $100M+ for SPY/QQQ/IWM/DIA, $10M+ otherwise. Not posted to social. |
| Market Pulse, ratings | `src/lib/intel/{pulse,rating,snapshot-core}.ts` | Computed at build time from the data branch (`TRADEHAX_DATA_DIR=data-branch/data` in deploy.yml). Formulas on `/about/methodology/`. |
| Logged history | `scripts/intel/log.mjs` (data.yml step "Log Market Pulse and ratings") | Writes `data/intel-history.json` (one row per NY session, 400 days) and `data/ai-context.json` (the AI digest). Accuracy appears only after 30 directional calls resolve (`src/lib/intel/track.ts`). |
| Ticker pages | `src/app/ticker/[symbol]/`, `src/lib/ticker/profile.ts` | Static for the 51 covered names, in the sitemap. Uncovered symbols still use `/t/?s=`. `bestTickerPath()` picks. |
| Gamma | `src/components/options/gex-board.tsx`, `src/lib/options/hedge-sim.ts` | The simulator uses `profile` from `/v1/chain-summary` once the worker is redeployed; until then it offers to reprice the full chain in the browser. |
| Search | `src/lib/search/route.ts` (tested) | Plain English → alert filters or pages, else the AI terminal. |
| Retention | `/watchlist/`, `/journal/`, `/outlook/`, home My Desk | localStorage only (`tradehax.watchlist`, `tradehax.trade-journal`). Returning visitors skip the hero intro (`data-returning`, set before paint). |
| AI Analyst | `/terminal/`, `src/lib/ai/client.ts`, `worker-ai/` | See 8.4. |

### 8.2 Data honesty rules (keep these)

- Flow-spike stories and alerts compare only full-chain sessions (`netGex != null`). The Nov 30 false spikes came from partial fallback captures (hotfix 1adebe7).
- No accuracy or performance number is shown until it is computed from `intel-history.json`. Until then the site says "tracking since <date>".
- Analyst rating changes are not shown: there is no free licensable source.
- VIX is not redistributed; SPY 30-day IV stands in and is labeled.

### 8.3 Turning on AdSense (news articles only)

1. In AdSense, add the site `tradehaxai.tech` and create display units: one for in-article (fluid "In-article" format works best), one for mid-article and one for end-of-article, or a single responsive unit for all three.
2. In GitHub → Settings → Secrets and variables → Actions → **Variables**, set `NEXT_PUBLIC_ADSENSE_CLIENT` to the `ca-pub-…` id and `NEXT_PUBLIC_ADSENSE_SLOT` to a slot id. Optionally set `NEXT_PUBLIC_ADSENSE_SLOT_INARTICLE`, `NEXT_PUBLIC_ADSENSE_SLOT_MID`, `NEXT_PUBLIC_ADSENSE_SLOT_END`.
3. Re-run Pages (`gh workflow run deploy.yml -R DarkModder33/tradehax-intel`). The build writes `/ads.txt` from the client id (`scripts/build/ads-txt.mjs`), and every article (old and new) gets three labeled "Advertisement" slots: after AI Takeaways, after the first section, and at the end. Never in alert or data tables.
4. Consent: in AdSense → Privacy & messaging, publish the Google-certified consent message (GDPR/US states). The script itself only loads when a slot scrolls within 600 px of view (`src/components/monetization/lazy-ad.tsx`), and slot height is reserved only when ads are on.
5. Unset the variable to turn everything off: no script, no boxes, no `ads.txt`.

The `/news/` index keeps its single default slot; the affiliate block and newsletter stay env-driven as before.

### 8.4 AI Analyst Worker `tradehax-ai`

- URL `https://tradehax-ai.mike-flaherty.workers.dev` (`/health`, `POST /v1/chat {question, history?, ticker?}`). Code in `worker-ai/index.js`, tests `node worker-ai/test.mjs`. Deployed through the Cloudflare API on Nov 30; `npx wrangler deploy` from `worker-ai/` works too.
- Models: the first **60** answers each UTC day use `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (about 90 neurons each), the rest `@cf/meta/llama-3.1-8b-instruct-fp8-fast` (about 15). Bindings: `AI`, `LIMITER` (rate limit 6 per minute per IP) and `USAGE` (KV `tradehax-ai-usage`, a daily counter capped at **300 answers per UTC day**). 60 × 90 + 240 × 15 ≈ 9,000 of the 10,000 free daily neurons: **$0**. Mike's Cloudflare plan could not be read (the connector lacked billing read), so if the account is on Workers Paid, check Workers AI usage in the dashboard after the first busy day.
- CORS and Origin are locked to `https://tradehaxai.tech` and `www`. Context is `https://tradehaxai.tech/data/ai-context.json`, cached 5 minutes. Over a limit, on a model error, or when the Worker is unreachable, the terminal returns a rules-based answer from the same digest and says so.

### 8.5 Testing tools on the box

`/workspace/tradehax-tools/`: `shots.mjs` (1280 + 390 screenshots, console errors, overflow; `CORS=1` emulates the production origin against a local server), `interact.mjs` (menus, simulator, terminal, search, journal, watchlist), `links.mjs` (internal link checker over `out/`), `localbuild.sh` (mirrors deploy.yml with data from `/tmp/d/data`).

---

## 9. Monetization: Free + Pro (Nov 30, 2026)

Mike approved paid tiers on Nov 30 and asked the bot to make the executive calls. Decisions:

| Decision | Choice | Why |
|---|---|---|
| Model | Free tier (ads) + **Pro $29/mo or $249/yr** (28% off) + Elite shown as "coming soon" only | Free keeps SEO and AdSense; one paid plan converts best at launch |
| Trial | **7 days, card required**, converts automatically; one trial per customer (a returning customer is billed immediately and told so) | Card-up-front trials convert far better; disclosed plainly |
| Cancellation | One click online (Account → Manage billing → Stripe portal), cancels at period end; trial cancel = no charge | FTC/California auto-renewal rules and chargeback risk; Mike's "people forget" idea is not used as a dark pattern |
| Reminder | Stripe's built-in trial reminder (for a 7-day trial Stripe sends it at trial start); our own email 3 days before the end (`trial_will_end`) once `RESEND_API_KEY` is set; `/account/` always shows the charge date | Free-tier Cloudflare can't email arbitrary addresses |
| Refunds | Trial cancel = $0; "forgot to cancel" refund within 7 days of any charge (once per 12 months); annual refundable within 14 days | Cheaper than chargebacks; written in `/legal/refunds/` |
| Sign-in | No accounts for free users. Pro is signed in from the completed Checkout; other devices use a one-time 15-minute link; email magic links when Resend is configured | Free, robust, no password storage |
| Gated (Pro) | Live alert tape (30 s polling of the worker), Smart Money Score filter and sort, dealer hedging simulator + gamma heatmap, browser notifications/sound for alert rules, unlimited AI Analyst (fair use 200/day), no ads | Free keeps: news, ticker pages, Pulse, outlook, alerts from each data run with scores, gamma levels/flip/strike chart, watchlist, journal, 5 AI answers/day |
| Honesty | Pricing never says "real-time": data is ~15 min delayed on both plans; Pro is faster only because it streams the tape | Data honesty rule (§6.14) |

### 9.1 What is where

| Piece | Code | Notes |
|---|---|---|
| Billing API Worker `tradehax-api` | `worker-api/` (README has the full runbook) | `https://tradehax-api.mike-flaherty.workers.dev`, D1 `tradehax-accounts` (`01518679-f1e2-4160-bfcb-d324b9d7d7a8`), rate limit 3302. Health shows `billing:false` until Stripe secrets are set |
| AI cap | `worker-ai/index.js` (`allowance`, `spendAllowance`) | D1 `ai_usage` table, hashed IP for free, user id for Pro. Response carries `plan`, `limit`, `remaining`, reason `free-cap` |
| Account store | `src/lib/account/store.ts`, `plans.ts` (tested) | Token `tradehax.session`, cached plan `tradehax.plan` (24 h); `<html data-plan="pro">` set before paint hides every ad (CSS in `globals.css`) |
| Gates | `src/components/account/pro-gate.tsx` (`ProGate`, `ProLock`, `PlanButton`) | Used in `alerts/feed.tsx`, `options/gex-board.tsx`, `alerts/desk.tsx`, `terminal/terminal.tsx`, `monetization/lazy-ad.tsx`. Static HTML renders the free state, so SEO pages are unchanged |
| Pages | `/plans/` (pricing, toggle, comparison, FAQ + FAQPage JSON-LD), `/account/` (noindex), `/legal/{terms,privacy,refunds,disclaimer}/` | Legal links in every footer and on the checkout button |
| Tests | `worker-api/test/*.test.mjs` (in `npm test`), `worker-ai/test.mjs`, `src/lib/account/plans.test.ts`; headless `/workspace/tradehax-tools/gating.mjs` (free, billing-on and mocked-Pro at 1280 and 390) | |
| Deploy Workers | `node worker-api/scripts/deploy-payload.mjs /workspace/tradehax-deploy/deploy.js` → Cloudflare MCP `execute` with `code: "$file:/workspace/tradehax-deploy/deploy.js"` | Keeps secrets; generates `SESSION_SECRET` only if missing |

**Known limit:** gating is enforced in the UI for data that is already public static JSON
(`/data/*.json`) and the public Heroku worker. The AI cap is enforced server-side. Moving the
live tape behind `tradehax-api` (token check, then proxy the worker) is the next hardening step
once there are paying members.

### 9.2 What Mike must do to take money

See `worker-api/README.md` → "Turning billing on". In short: Stripe account (test mode) →
`STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as secrets on the `tradehax-api` Worker →
webhook endpoint `https://tradehax-api.mike-flaherty.workers.dev/v1/stripe/webhook` → test with
4242 4242 4242 4242 → repeat with live keys. Also: Cloudflare Email Routing for
`support@tradehaxai.tech` (it is the contact on every legal page), and optionally a Resend API key.

---

## 7. Pending and next tasks

| # | Task | Blocked on |
|---|---|---|
| 1 | Backport GitHub-only b10984d and 778595c (social.yml, seed-ledger, ledger persistence, actions v7) to Origin | Origin agent `bc-60393dc8` |
| 2 | X posting: add `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` | Mike creates the X developer app |
| 3 | Web push: VAPID keypair plus a Cloudflare KV namespace and an API token, set as Heroku config vars | Keys |
| 4 | Monetization: ~~`NEXT_PUBLIC_ADSENSE_CLIENT` and `_SLOT`~~ (done Nov 30); still open: `NEXT_PUBLIC_NEWSLETTER_URL` and affiliate rows in `content/affiliates.json` | Mike's account IDs |
| 5 | Google Search Console: set `NEXT_PUBLIC_GSC_VERIFICATION`, then submit `/sitemap.xml` and `/news-sitemap.xml` | Mike's GSC property |
| 6 | ~~Make the data and news schedule reliable~~ done Nov 23 (gotcha 9). Backport the Nov 23 evening GitHub-only commits listed in BUILD_LOG to Origin. | Origin agent |
| 7 | **MIT LICENSE**: deferred by Mike. Do not add it until he says so. | Mike |
| 9 | Delete the 3 false Treasury (DGS2/DGS10/DGS30) posts on Discord by hand. They predate message-id logging. | Mike |
| 12 | Backport the v2 commits (3433b80, d3b48a0, 5afa3ce, 7ad5a32, b1661a3, and the docs commit) to Origin | Origin agent |
| 13 | Alert posting knobs (repo variables): `SOCIAL_ALERTS=0` turns it off; `SOCIAL_ALERT_CAP` (5) and `SOCIAL_ALERT_DAY_CAP` (30) | — |
| 10 | Backport the premium push (647d0dc, aca34c1, 1af13cd, 55364ee, 0b01476, f40a82c, 9a924bb, c3e47f9, and the docs commit) to Origin | Origin agent |
| 11 | Senate trades: eFD needs the agreement cookie flow. Push alerts and 13F are deferred. | — |
| 8 | Optional: `SEC_USER_AGENT` with a real contact, and rename the Telegram link to `tradehaxintel` | — |
| 14 | Backport the launch commits (BUILD_LOG, Nov 30) to Origin | Origin agent |
| 15 | Redeploy the Heroku worker so `/v1/chain-summary` carries `profile` (runbook §4) | `HEROKU_API_KEY` back on the box |
| 16 | ~~Delete the false Nov 30 flow-spike posts~~ Done Nov 30, 7:29 PM ET, with Mike's approval: 22 Telegram and 22 Discord posts deleted (run 46545581379), recorded under `retracted` in the ledger. To retract posts later, run `retract-posts.yml` with the ledger keys (it defaults to a dry run). | — |
| 17 | ~~AdSense ids (§8.3)~~ done Nov 30 (client 7:47 PM, slot 8:03 PM ET); `/ads.txt` live. Remaining: site approval in AdSense and the consent message (§8.3 step 4) | Google review |
| 18 | ~~Discord invite link for `/community/`~~ done Nov 30 | — |
| 19 | **Turn billing on:** Stripe account, `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` on `tradehax-api`, webhook endpoint (§9.2, `worker-api/README.md`) | Mike |
| 20 | `support@tradehaxai.tech` forwarding (Cloudflare Email Routing → Mike's inbox); it is the contact on the legal pages | Mike |
| 21 | Optional: `RESEND_API_KEY` (+ DNS records for tradehaxai.tech) for email sign-in links and our own trial-ending email | Mike |
| 22 | Have the legal pages reviewed; add the legal entity name and state to Terms §12 once known | Mike |
| 23 | Server-side gating of the live tape (proxy the worker through `tradehax-api` for Pro tokens) | after first paying members |
| 24 | Backport the monetization commits (BUILD_LOG, Nov 30 night) to Origin | Origin agent |

Ideas past these: regime weights, meta-labeling, a nightly model fit, Senate filings, and Polymarket and crypto whale extras (spec P6).
