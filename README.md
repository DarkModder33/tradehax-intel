# TradeHax AI

**Institutional market intelligence for retail traders.** Smart-money options flow with a 0–100 score, dealer gamma maps and a hedging simulator, dark-pool prints, insider and Congress trades, an AI analyst grounded in the site's own data, and an auto-generated newswire. Free to use, with an optional Pro plan.

| | |
|---|---|
| **Live site** | https://tradehaxai.tech/ (GitHub Pages, DNS on Cloudflare) |
| **Pricing** | https://tradehaxai.tech/plans/ · Free, or Pro $29/mo or $249/yr with a 7-day free trial |
| **Newswire** | https://tradehaxai.tech/news/ ([RSS](https://tradehaxai.tech/news/feed.xml) · [Atom](https://tradehaxai.tech/news/atom.xml)) |
| **AI Analyst** | https://tradehaxai.tech/terminal/ (Worker `tradehax-ai`) |
| **Billing API** | https://tradehax-api.mike-flaherty.workers.dev/health (Worker `tradehax-api`) |
| **Flow worker** | Heroku app `tradehax-intel-worker` (`/health` is public) |
| **Community** | Telegram channel **Intel** (`t.me/tradehsxintel`) and Discord (invite on `/community/`) |

> **Taking over this repo?** Read [`docs/HANDOFF.md`](docs/HANDOFF.md) first (two-repo setup, where secrets and state live, gotchas, open tasks). [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md) is the dated history of every change, [`docs/BRAND.md`](docs/BRAND.md) is the brand guide, and [`worker-api/README.md`](worker-api/README.md) is the billing runbook.

TradeHax is research software, not a broker and not investment advice. Every number on screen comes from a named public source; nothing is invented. Delayed or inferred data is labeled, and no accuracy figure is shown until it has been measured.

_Status as of November 30, 2026 (ET)._

---

## Status at a glance

| Area | State |
|---|---|
| Site, data runs, news, ticker pages | ✅ Live. Pages deploys on every push to `main` and after each successful data run |
| Launch build (brand, Smart Money Score, AI Takeaways, gamma tools, Market Pulse, ticker pages, search, retention pages) | ✅ Live since Nov 30 |
| AI Analyst (`tradehax-ai`) | ✅ Live. Free: 5 answers/day; Pro: unlimited (fair use) |
| AdSense | ✅ Live on articles (client `ca-pub-4900992244010733`, slot `3945421659` via repo variables); site under Google review |
| Free + Pro plans, accounts, legal pages | ✅ Live. **Billing is off** until Stripe keys are set (the Pro button reads "Checkout opens soon") |
| Social: Telegram, Discord | ✅ Auto-posting |
| Social: X | ⏸ Skipped (needs paid X API credit and four keys) |
| Social: Facebook Page | ⏳ Pending, not configured |
| Heroku worker redeploy (chain profile for the simulator) | ⏳ Waiting on a Heroku API key |
| Origin backport of the GitHub-only commits | ⏳ Open |

## Features and routes

The site is a static export: every route is pre-rendered and fetches data in the browser. Parameters usually go in the query string (`/chart/?s=NVDA`). Dynamic segments are generated at build time: news stories and hubs, and the 51 ticker pages.

### Launch build (Nov 30, 2026)

- **Brand:** TradeHax AI mark and wordmark (`public/brand/`), favicon and app icons, a desk byline and logo on every article, and 1200×630 share images with the logo for every story.
- **Smart money alerts** (`/alerts/`): every sweep, block and off-exchange print gets a **Smart Money Score** (6 rules, 100 points) with a reason checklist and a one-line summary. Filters for ticker, type, side, sector, market cap, expiry, premium and score, mirrored in the URL.
- **News with AI Takeaways:** each article opens with a takeaways box and its own chart graphic; three labeled ad slots per article for free visitors.
- **Gamma tools** (`/gex/`): gamma by strike, gamma flip and call/put walls, the flip map, a dealer hedging simulator and a strike-by-expiry heatmap.
- **Market Pulse:** a 0–100 composite, computed at build time and logged daily; formulas on `/about/methodology/`. Accuracy reads "tracking since Nov 30" until 30 calls resolve.
- **Ticker pages:** static `/ticker/SYM/` for the 51 covered names (chart, six-factor rating, technicals, flow, options, gamma, dark pool, insiders, Congress, earnings, news), indexed in the sitemap; `/tickers/` lists them.
- **Search** (`/search/`, ⌘K): plain English routes to alert filters, pages or the AI terminal.
- **Retention:** `/watchlist/`, `/journal/` (trade journal), `/outlook/` (daily outlook) and My Desk on the home page, all saved in the browser.
- **AI Terminal** (`/terminal/` and the floating Ask AI button): answers only from the site's published digest. Free visitors get **5 answers a day**, Pro members unlimited (fair use 200/day); a rules-based answer covers caps and outages.

### All routes

| Group | Routes | What they do |
|---|---|---|
| Home | `/` | Hero, Market Pulse, top-scored prints, My Desk for returning visitors |
| Flow | `/alerts/`, `/alerts/rules/`, `/flow/`, `/flow/alerts/`, `/flow/interval/`, `/flow/history/`, `/flow/hot/`, `/offex/`, `/tide/` | Smart money alerts, alert rules, live tape (Alpaca OPRA, ~15 min delayed), interval and history views, hot contracts, off-exchange prints, tide and NOPE |
| Options and gamma | `/gex/`, `/chain/`, `/vol/`, `/strategy/`, `/oi/`, `/spx/`, `/c/?occ=` | Gamma tools, delayed chain, IV rank and term structure, strategy builder, OI change, SPX positioning, contract detail |
| Intelligence | `/terminal/`, `/news/`, `/news/YYYY/MM/slug/`, `/news/t/TICKER/`, `/news/type/TYPE/`, `/earnings/`, `/insiders/`, `/congress/`, `/institutions/` | AI Analyst, newswire and hubs, filings and calendars |
| Markets | `/markets/`, `/screener/`, `/map/`, `/rotation/`, `/macro/`, `/seasonality/`, `/calendar/`, `/etf/`, `/shorts/` | Cross-asset board, screener (query language, CSV), heatmap, rotation, FRED macro, seasonality, ETF flows, short data |
| Tickers | `/ticker/SYM/`, `/tickers/`, `/t/?s=` | Static ticker pages; `/t/` hub for uncovered symbols |
| Research | `/chart/`, `/backtest/`, `/lab/`, `/desk/` | Charts with gamma and flow overlays, backtest lab, in-browser Python, multi-timeframe signal desk |
| You | `/watchlist/`, `/journal/`, `/outlook/`, `/portfolio/`, `/workspace/`, `/popout/` | Browser-only watchlist, journal, outlook, paper book, panel grid, PiP tape |
| Plans and account | `/plans/`, `/account/` | Pricing, trial terms, FAQ; plan status, manage billing or cancel, sign-in links (noindex) |
| Company and legal | `/about/`, `/about/methodology/`, `/community/`, `/learn/`, `/status/`, `/legal/terms/`, `/legal/privacy/`, `/legal/refunds/`, `/legal/disclaimer/` | About, methodology, Telegram and Discord, education, dataset and worker health, legal pages |

SEO outputs: `/sitemap.xml`, `/robots.txt`, `/news-sitemap.xml` (last 48 hours), RSS and Atom, share cards under `/news/og/`, per-page metadata and JSON-LD (WebApplication offers, FAQPage on `/plans/`), IndexNow key at `/a7c3e91b4d2f48e0a1b6c5d4e3f2a190.txt`, `ads.txt`, PWA manifest and service worker.

## Architecture

```mermaid
flowchart LR
  subgraph Sources["Public data sources"]
    CBOE["Cboe delayed chains"]
    ALP["Alpaca free (OPRA ~15 min, SIP)"]
    SEC["SEC EDGAR, House PTR, FINRA, FRED, Nasdaq, SPDR"]
  end

  subgraph GHA["GitHub Actions (DarkModder33/tradehax-intel)"]
    D["data.yml: datasets, alerts, news,<br/>Pulse log, AI digest, IndexNow, social"]
    P["deploy.yml: lint, test, feeds, OG,<br/>next build --webpack, Pages"]
    S["social.yml: manual posting"]
    R["retract-posts.yml: delete posts by ledger key"]
  end

  DB[("data branch<br/>data/*.json, news/stories.json,<br/>intel-history.json, ai-context.json,<br/>social-posted.json")]

  subgraph HK["Heroku"]
    W["tradehax-intel-worker<br/>/v1/flow, /v1/offex, /v1/chain-summary, ..."]
  end

  subgraph CF["Cloudflare Workers (free)"]
    CRON["tradehax-cron<br/>backup dispatch of data.yml"]
    AI["tradehax-ai<br/>Workers AI, KV, rate limit"]
    API["tradehax-api<br/>accounts, entitlements, Stripe"]
    D1[("D1 tradehax-accounts")]
  end

  PAGES["GitHub Pages<br/>tradehaxai.tech"]
  BROWSER["Browser<br/>static Next.js app"]
  SOC["Telegram · Discord"]
  STRIPE["Stripe Checkout,<br/>Customer Portal, webhooks"]

  CBOE --> W
  ALP --> W
  SEC --> D
  CBOE --> D
  ALP --> D
  W -- "/v1/history" --> D
  CRON -- "workflow_dispatch" --> D
  D -- "push" --> DB
  D -- "workflow_run" --> P
  DB --> P
  P --> PAGES --> BROWSER
  D --> SOC
  S --> SOC
  R --> SOC
  BROWSER -- "live JSON" --> W
  BROWSER -- "/v1/chat (Bearer token optional)" --> AI
  AI -- "ai-context.json" --> PAGES
  BROWSER -- "/v1/me, /v1/checkout, /v1/portal" --> API
  API --> D1
  AI --> D1
  API <--> STRIPE
  STRIPE -- "webhook" --> API
```

| Part | Where | Role |
|---|---|---|
| Static site | `src/` | Next.js 16 App Router, `output: "export"`, `trailingSlash: true`. No server routes |
| Data jobs | `.github/workflows/data.yml`, `scripts/` | Precompute datasets, alerts, news, Market Pulse history and the AI digest onto the orphan `data` branch |
| Pages deploy | `.github/workflows/deploy.yml` | Builds `main` with the `data` branch overlaid and publishes to Pages |
| Flow worker | `worker/` (Heroku, Basic dyno) | Polls Cboe and Alpaca, keeps live state in memory, serves CORS-locked JSON |
| `tradehax-cron` | `worker-cron/` | Cloudflare cron at :17/:47 that dispatches `data.yml` when GitHub's schedule misses |
| `tradehax-ai` | `worker-ai/` | AI Analyst on Workers AI (Llama 3.3 70B for the first 60 answers a day, then 3.1 8B; 300 answers/day; 6/min per IP) |
| `tradehax-quote` | `worker-quote/` | Live quotes with pre-market (4:00–9:30 ET) and after-hours (16:00–20:00 ET) prices for ticker headlines, `/tickers/` and watch cards. Keyless Nasdaq real-time with a Yahoo fallback, 20 s edge cache, CORS to the site, covered tickers only |
| `tradehax-api` | `worker-api/` | Accounts, Pro entitlements, Stripe Checkout, webhooks and portal; D1 `tradehax-accounts` |

### Code map

```
src/app/                  routes, sitemap.ts, robots.ts, layout.tsx
src/components/           UI by area (alerts, options, account, legal, news, home, terminal, ui/ = shadcn)
src/lib/alerts            alert feed, Smart Money Score
src/lib/intel             Market Pulse, ticker rating, track record
src/lib/account           plans, prices and the browser account store
src/lib/ai                AI client with rules-based fallback
src/lib/indicators|stats|engine   signal votes, Wilson/BH/deflated Sharpe, backtests
src/lib/options|flow|sources      gamma, hedge simulator, chain feeds, flow classification
src/lib/datasets|news|social|monetization
scripts/data|alerts|intel|news|social|build    data jobs, alerts, Pulse log, newswire, posting, build helpers
worker/                   Heroku flow worker
worker-ai/                tradehax-ai Worker (+ test.mjs)
worker-api/               tradehax-api Worker, schema.sql, tests, Stripe setup and deploy scripts
worker-cron/              tradehax-cron Worker
worker-quote/             tradehax-quote Worker (live quotes, extended hours)
content/                  seed news, affiliates.json
public/                   CNAME, brand/, seed data, icons, manifest, sw.js
docs/                     HANDOFF.md, BUILD_LOG.md, BRAND.md
```

## Monetization

### Advertising (live)

- Google AdSense client **`ca-pub-4900992244010733`**, display slot **`3945421659`**, set as GitHub repo **variables** `NEXT_PUBLIC_ADSENSE_CLIENT` and `NEXT_PUBLIC_ADSENSE_SLOT`.
- The build adds the AdSense loader and `google-adsense-account` meta site-wide, writes `/ads.txt`, and renders three labeled slots per article (after AI Takeaways, mid-article, end). Slots load lazily and never appear inside alert feeds or data tables.
- Pro members see no ads: slots aren't rendered and `<html data-plan="pro">` hides anything else.

### Plans

| | Free | Pro |
|---|---|---|
| Price | $0, no account | **$29/month or $249/year** (28% off), **7-day free trial, card required**, renews until canceled |
| Alerts | Feed from each data run, with scores | Live tape refreshed every 30 s, score filters and sort |
| Gamma | Levels, flip, walls, strike chart | Plus hedging simulator and strike-by-expiry heatmap |
| AI Analyst | 5 answers a day | Unlimited (fair use 200/day) |
| Alert rules | Rules and in-tab history | Plus browser notifications and sound |
| Ads | Labeled ads on articles | None |
| Data delay | ~15 min | ~15 min (Pro is faster because it streams, not because the source is real-time) |

Elite (API, webhooks, SMS) is shown as "coming soon" only. Cancellation is one click online (Account → Manage billing → Stripe portal); canceling during the trial costs nothing. Terms, privacy, refund and disclaimer pages are linked in every footer and beside the checkout button.

### Billing status: off until Stripe keys are set

The `tradehax-api` Worker is deployed with its D1 database and a session secret. Checkout turns on when two **Cloudflare secrets on `tradehax-api`** are set:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

Webhook endpoint to register in Stripe: **`https://tradehax-api.mike-flaherty.workers.dev/v1/stripe/webhook`** with `checkout.session.completed`, `customer.subscription.created|updated|deleted|trial_will_end|paused|resumed`, `invoice.payment_failed` and `invoice.paid`.

Product, prices (lookup keys `tradehax_pro_monthly`, `tradehax_pro_annual`) and the portal configuration are created on first use, or with `STRIPE_SECRET_KEY=… node worker-api/scripts/stripe-setup.mjs`. Full steps, test card and go-live: [`worker-api/README.md`](worker-api/README.md).

## Social posting

| Channel | Status | Notes |
|---|---|---|
| Telegram | ✅ Live | Channel **Intel** via bot @hackavellibot (numeric chat id) |
| Discord | ✅ Live | Webhook; posted with `?wait=true` so message ids are logged |
| X | ⏸ Skipped | Adapter built (API v2, OAuth 1.0a); needs paid X API credit and the four `X_*` secrets |
| Facebook Page | ⏳ Pending | Not configured |
| Bluesky, Mastodon | Stubbed | |

`data.yml` posts new stories (cap 8 per run) and high-score flow alerts (`SOCIAL_ALERTS`, `SOCIAL_ALERT_CAP` 5, `SOCIAL_ALERT_DAY_CAP` 30). The ledger `data/social-posted.json` on the `data` branch records which networks got each story and their message ids, so nothing posts twice. `social.yml` posts by hand (`dry_run`, `cap`, `platforms`). `retract-posts.yml` deletes posts by ledger key on Telegram and Discord (dry run by default) and records them under `retracted`; it was used on Nov 30 to remove 22 false flow-spike posts per channel.

## Configuration (names only)

Values live in GitHub secrets/variables, Heroku config vars, Cloudflare Worker secrets, or `.env.local`. They are never committed. [`docs/HANDOFF.md` §3](docs/HANDOFF.md#3-secrets-and-environment) shows what is set.

| Where | Names |
|---|---|
| GitHub **secrets** (data + social) | `ALPACA_KEY_ID`, `ALPACA_SECRET`, `DISCORD_WEBHOOK_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (all set); `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`, `SEC_USER_AGENT`, `FINNHUB_KEY`, `FRED_KEY`, `WORKER_PUBLISH_TOKEN` (unset, optional) |
| GitHub **variables** | `NEXT_PUBLIC_ADSENSE_CLIENT`, `NEXT_PUBLIC_ADSENSE_SLOT` (set); optional `NEXT_PUBLIC_ADSENSE_SLOT_INARTICLE`, `_MID`, `_END`, `NEXT_PUBLIC_NEWSLETTER_URL`, `NEXT_PUBLIC_GSC_VERIFICATION`, `WORKER_URL`, `AI_URL`, `PAGES_BASE_PATH`, `SOCIAL_AUTOPOST`, `SOCIAL_DRYRUN`, `SOCIAL_CAP`, `SOCIAL_ALERTS`, `SOCIAL_ALERT_CAP`, `SOCIAL_ALERT_DAY_CAP` |
| Heroku `tradehax-intel-worker` | `ALPACA_KEY_ID`, `ALPACA_SECRET`, `ALLOWED_ORIGIN`, `NODE_ENV`, `WORKER_PUBLISH_TOKEN` (set); push: `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`, `CF_ACCOUNT_ID`, `CF_KV_NAMESPACE_ID`, `CF_API_TOKEN` (unset); tuning vars |
| Cloudflare `tradehax-api` | `SESSION_SECRET` (set); `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (unset, turn billing on); optional `RESEND_API_KEY`, `STRIPE_PORTAL_LOGIN_URL`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_PORTAL_CONFIG`, `EMAIL_FROM`, `SITE_URL`, `DEV_ORIGINS`; bindings `DB`, `LIMITER` |
| Cloudflare `tradehax-ai` | `SESSION_SECRET` (set, shared); bindings `AI`, `LIMITER`, `USAGE` (KV), `DB` |
| Cloudflare `tradehax-cron` | `GH_TOKEN` (set) |
| Build-only | `BUDGET_STRICT`, `INDEXNOW` (inline in `data.yml`), `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_AI_URL`, `NEXT_PUBLIC_WORKER_URL` (defaults point at production) |

## Local development

```bash
npm install
npm run dev            # http://localhost:3000/
npm run lint           # eslint (runs in CI before tests)
npm test               # vitest: 81 files / 289 tests, includes worker-api
node worker-ai/test.mjs   # AI Worker tests (needs an ai-context.json, CTX=path)
npx tsc --noEmit
```

- No keys are needed: the browser uses keyless sources and the public workers. `NEXT_PUBLIC_MARKET_DATA_PROVIDER=mock` forces the labeled demo feed; `NEXT_PUBLIC_WORKER_URL=off` hides live panels.
- The APIs only answer `https://tradehaxai.tech`, so locally the account and AI calls fall back gracefully (free state, rules-based answers).
- Datasets: `DATA_DIR=/tmp/data node --experimental-strip-types scripts/data/run.mjs`. News: `node scripts/news/generate.mjs`, then `node scripts/news/feeds.mjs && node scripts/news/og.mjs`.
- Social dry run: `SOCIAL_DRYRUN=1 SOCIAL_AUTOPOST=1 node scripts/social/post.mjs` (nothing is sent without secrets).
- Flow worker: `cd worker && npm i --no-save esbuild && node build.mjs && node dist/server.mjs`.

## Build

```bash
node --experimental-strip-types scripts/build/ads-txt.mjs   # ads.txt from the AdSense client
npm run build                                               # next build --webpack → out/
node scripts/build/sw-manifest.mjs out                      # service-worker precache list
node scripts/build/budget.mjs                               # first-load JS budget (600 KB, warns)
```

- **Webpack, not Turbopack** (Turbopack stalls on the export). **`next.config.mjs` must stay `.mjs`** (`configure-pages` breaks a `.ts` config). Set `TRADEHAX_DATA_DIR` to a data-branch checkout to compute Pulse and ratings at build time.

## Deploy

| Target | How |
|---|---|
| Site (Pages) | Push to `main`. `deploy.yml` also runs after each successful `data.yml` and on manual dispatch. Watch with `gh run list -R DarkModder33/tradehax-intel` |
| Data refresh | `gh workflow run data.yml -R DarkModder33/tradehax-intel` (`tradehax-cron` backs up the schedule) |
| Social | `gh workflow run social.yml -R DarkModder33/tradehax-intel -f dry_run=1 -f cap=1 -f platforms=discord,telegram` |
| Retract posts | `gh workflow run retract-posts.yml -R DarkModder33/tradehax-intel -f keys=<ledger keys>` (dry run by default) |
| Heroku worker | `(cd worker && npm i esbuild --no-save) && HEROKU_API_KEY=… bash worker/deploy-heroku.sh tradehax-intel-worker` |
| `tradehax-api` + `tradehax-ai` | `node worker-api/scripts/deploy-payload.mjs /workspace/tradehax-deploy/deploy.js`, then run it through the Cloudflare API (`execute`); or `npx wrangler deploy` in `worker-api/` and `worker-ai/`. Secrets are preserved |
| `tradehax-quote` | `node worker-quote/deploy-payload.mjs /workspace/tradehax-deploy/deploy-quote.js`, then run it through `execute`; or `npx wrangler deploy` in `worker-quote/`. No secrets |
| D1 schema | `npx wrangler d1 execute tradehax-accounts --remote --file worker-api/src/schema.sql` (idempotent) |
| `tradehax-cron` | `npx wrangler deploy` in `worker-cron/` |

## Data sources

- **Options chains:** Cboe delayed quotes (`cdn.cboe.com`) with browser headers. On a 403 or 5xx, the code falls back to Alpaca indicative snapshots, then Yahoo `/v7/finance/options` (685db2c). The payload says which feed answered.
- **Prints and bars:** Alpaca free plan. OPRA trades arrive 15 minutes delayed, SIP stock trades feed the TRF off-exchange prints, and SIP bars back `/v1/bars`.
- **Browser quotes:** the Yahoo chart endpoint through `proxy.cors.dev`, the CNBC cross-check, CoinGecko for crypto, and Yahoo search for headlines.
- **Datasets:** SEC EDGAR (Form 4, 13F, FTD), House PTR, FINRA short interest, FRED CSV, Nasdaq calendars and the screener universe, and SPDR NAV workbooks.

## Desk signal scoring


The indicator module is pure and unit-tested. It does not know which vendor produced the bars.

| Vote | Weight | What it looks at |
| --- | --- | --- |
| EMA 9/21 | 22% | Stack, fresh cross, and whether the gap is widening |
| MACD 12/26/9 | 22% | Histogram sign, expansion, and signal-line crosses |
| RSI 14 | 18% | Wilder RSI: oversold, overbought, or a rising/falling mid-range |
| VWAP | 18% | Session VWAP on intraday bars, 20-session VWAP on the daily |
| Volume | 20% | Latest bar versus the previous 20, and whether the bar closed up or down |

Weights live in `src/lib/indicators/score.ts` (`FACTOR_WEIGHTS`). The desk legend reads those same constants.

The weighted average of the votes is `net`, from -1 to +1. Confidence is 70% the size of that vote and 30% how many factors that took a side agree, then scaled down when some factors stay neutral. A single loud indicator cannot score like a full agreement. If `net` is within 0.12 of zero, the timeframe is mixed. A timeframe needs 40 bars before it is scored. Below that, the card says there is not enough history.

Timeframe agreement is separate. It counts how many of the six timeframes share a side, and it calls out the case where 1m/5m/15m fight 1h/4h/1D.

Each live card also shows a measured history line. The legacy vote is replayed on older bars. A position is entered only when the absolute score reaches 0.60, and it is filled at the next bar's open, not the signal close. It is scored over the next 5 bars (1m), 6 bars (5m), 4 bars (15m and 1h), 3 bars (4h), or 5 bars (1D), after a round-trip cost. The line quotes a Wilson 95% interval, a beta-binomial shrink toward 50%, the sample size, and gross versus net expectancy in basis points. "Significant" appears only when the Wilson lower bound is above 50% and the cell survives Benjamini–Hochberg at q = 0.10 across the symbol, timeframe, and direction cells. Otherwise the card says "Not significant." A walk-forward L2 logistic combiner is fit on the same bars and is adopted only when its out-of-sample log loss and Brier score beat both the base rate and the legacy vote. The track-record line shows the trial count and a deflated Sharpe. Live calls are stored in this browser and scored the same way once those forward bars exist.

A **Pop out** button on the desk and on each card opens a compact live tape. Chromium browsers (Chrome, Edge, Opera, and other Chromium shells from version 116) use the Document Picture-in-Picture API, which floats an always-on-top window. Firefox and Safari do not support that API, so the same button opens a normal resizable window at `/popout/?symbols=SPY,NVDA&tf=5m`. That page is part of the static export and works on its own. Both windows share the latest briefing over `BroadcastChannel` when the desk is open, and the pop-out fetches for itself when it is the only window. The symbol list, timeframe, and the optional flip sound (off until you turn it on) are stored in `localStorage`. Opening the link applies its query; a reload keeps the last choice made in the window.

The desk also loads a second price source, CNBC's public charts, to fill a symbol Yahoo missed and to flag last prices that differ by more than 1.5%. VIX, SPY, and QQQ daily charts from CNBC set a risk-on or risk-off note. Sector ETFs are ranked against SPY over 20 days. Bitcoin and Ethereum come from CoinGecko. Headlines come from Yahoo's public search endpoint through the same keyless proxy. Earnings dates are labeled unavailable: no keyless browser calendar responded. Stooq did not send CORS headers, so it is not used.

## News engine

`scripts/news/engine.mjs` writes stories **deterministically from stored datasets**. It uses no LLM, and every number in a story comes from the input files. A story is kept only when a figure clears a fixed threshold (`THRESHOLDS`: movers ±8% over 5 sessions, sector spread 4%, FTD notional $20M, an insider cluster of 2 or more owners, OI change of 500 contracts or more and 25% or more, IV rank at or above 0.9 or at or below 0.1, and others). Story types: `mover`, `rotation`, `short`, `ftd`, `insider`, `unusual`, `earnings`, `macro`, and `iv`. There are at most 10 fresh stories per run (`NEWS_CAP`), merged with earlier stories by id (`TICKER|type|date`). Every story carries the disclaimer "Auto-generated from market data — not investment advice."

## Known gaps and roadmap

| # | Item | Owner / blocker |
|---|---|---|
| 1 | **Turn billing on:** Stripe account, then `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` on `tradehax-api`, webhook endpoint registered, test with 4242 card, then live keys | Mike |
| 2 | **`support@tradehaxai.tech`** forwarding through Cloudflare Email Routing. It is the contact on every legal page | Mike |
| 3 | **Legal entity and state** in Terms §12, and a review of the legal pages | Mike |
| 4 | Optional **Resend** API key for email sign-in links and our own trial-ending email (Cloudflare can't email arbitrary addresses on the free plan) | Mike |
| 5 | **Server-side gating:** Pro features are gated in the UI over public data; only the AI cap is enforced server-side. Next: proxy the live tape through `tradehax-api` for Pro tokens | After first paying members |
| 6 | **Heroku redeploy** so `/v1/chain-summary` carries the gamma profile (simulator then skips the in-browser repricing) | New `HEROKU_API_KEY` |
| 7 | **Origin backport** of the GitHub-only commits (launch, monetization, social workflows) into `irishmikeflaherty/tradehax-intel` | Origin agent |
| 8 | X posting (paid API credit + keys) and a Facebook Page adapter | Mike |
| 9 | Web push (VAPID keys + KV), Search Console verification, newsletter, affiliates | Keys and accounts |
| 10 | Elite tier (API, webhooks, SMS), Senate filings, regime weighting | Later |

The full, numbered task list lives in [`docs/HANDOFF.md` §7](docs/HANDOFF.md#7-pending-and-next-tasks).

## Tests

`npm test` runs Vitest over 81 files / 289 tests with no network calls: indicator math and stats, chain parsing and feed fallbacks, datasets, flow classification, the Smart Money Score, Pulse and ratings, the news engine, social adapters, search routing, SEO metadata, plans and account helpers, and the billing Worker (entitlements, session tokens, Stripe signature checks, the webhook lifecycle on a real SQLite D1 shim, and the API flow against a fake Stripe). `node worker-ai/test.mjs` covers the AI Worker, including the free cap and Pro tokens.

## Docs

- [`docs/HANDOFF.md`](docs/HANDOFF.md): operating guide, secrets by name, runbooks, gotchas, open tasks
- [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md): dated change history with commit SHAs and run ids
- [`docs/BRAND.md`](docs/BRAND.md): logo, colors, type and share-image rules
- [`worker-api/README.md`](worker-api/README.md): accounts, entitlements and Stripe billing runbook
- [`worker-cron/README.md`](worker-cron/README.md): backup scheduler

## License

There is **no LICENSE file yet**; MIT is planned but deferred by the owner. Until then, all rights are reserved. `NOTICE` credits third-party code (lightweight-charts, Apache-2.0).

## Disclaimer

TradeHax AI is information and education, not investment advice, and not a promise that a high score will make money. See https://tradehaxai.tech/legal/disclaimer/.
