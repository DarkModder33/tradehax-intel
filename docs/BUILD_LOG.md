# TradeHax Intel: Build Log

A dated history of what was built, what broke, and how it was fixed. Times are **Eastern (ET)**, taken from commit and run timestamps. SHAs are GitHub `DarkModder33/tradehax-intel` `main`. Origin (`irishmikeflaherty/tradehax-intel`) commits keep **the same SHAs** on GitHub because they arrive through normal merges. A commit marked **[GH]** exists only on GitHub (see [HANDOFF §1](HANDOFF.md#1-two-repo-setup-and-merge-rules)). Run IDs are GitHub Actions runs.

---

## Fri 2026-11-14: v1 desk

| Time | SHA | Change |
|---|---|---|
| 9:16 PM | 43069bd | Initialize project (Next.js) |
| 10:17 PM | 19fe905 | **v1 dashboard.** Watchlist, a ranked signal feed (EMA 9/21, MACD, RSI 14, VWAP, volume votes), side-by-side timeframes, Yahoo through `proxy.cors.dev`, and a labeled demo feed |

## Sun 2026-11-15: static export, parity phases P0–P5, live worker

**Morning: getting onto GitHub Pages**

| Time | SHA | Change |
|---|---|---|
| 11:28 AM | ea0b8ad | Documented a Vercel deploy. Dropped later in favor of Pages, which is free and has no server. |
| 11:41 AM | 6442ae7 | Static export for GitHub Pages (`output: "export"`) |
| 12:30 PM | 50a2cad | Measured hit rates, a CNBC cross-check, and market regime |
| 12:38 PM | 9beaa73 [GH] | Re-ran deploy after switching the Pages source to **GitHub Actions** |
| 12:41 PM | 0384279 [GH] | **Fix:** Pages builds failed (runs 43737902498, 43741743546, 43742253074) because the Turbopack CSS loader could not resolve `tw-animate-css`. Switched to the Tailwind PostCSS plugin. |
| 12:55 PM | 2647d31 | Signal scoring with Wilson intervals, costs, BH correction, and a gated walk-forward logistic |
| 1:22 PM | e6ae900 | Pop-out live tape (Document PiP plus a `/popout/` window fallback). Merged as 1d3c0ed. |
| 1:28 PM | cffa924 [GH] → a91d47f | **Fix:** `/popout/` returned 404 on Pages because `configure-pages` rewrote `next.config.ts` and dropped `trailingSlash`. Fixed for good by moving to **`next.config.mjs`** (a91d47f). |

**Afternoon: options and market-structure parity (from the `tradehax-uw-parity-spec`)**

| Time | SHA | Change |
|---|---|---|
| 5:32 PM | 24c0f1e | **P0** source adapters, DataBadge, and the dataset workflow skeleton |
| 5:34 PM | a5a42f4 | **P1** delayed-chain gamma, volatility, hot contracts, and strategy payoff (Cboe, in the browser) |
| 5:39 PM | f6c8e2c | **P2** precomputed insiders, Congress, shorts, and calendars |
| 5:41 PM | 9ff592e | **P3/P4** flow worker (`worker/`) and delayed stand-ins for live panels. Merged as c4e7e66. |
| 5:47 PM | — | First `data` run failed (43771203206) |
| 5:54 PM | 4ff014d | **Fix:** publish only `data/` on an **orphan `data` branch** (force-added, since it is gitignored on main). Retry Nasdaq and SPDR with a browser UA, and take SPY flows from the NAV workbook. Pages now triggers on `workflow_run` of `data`. Merged as cc849c8. Data run 43772278964 succeeded at 5:59 PM. |
| 6:37 PM | 1d2ff3e | **Heroku worker `tradehax-intel-worker` live.** Flow, tide, and off-ex pages read the live tape. Merged as c2e2d53. |
| 7:31 PM | 3f54010 | Static ticker overview plus a ⌘K search |
| 7:32 PM | 4adede0 | **P5** watchlists and browser alert rules |
| 7:35 PM | 6887adc, 1f52197 | Wider worker universe, `/v1/history`, the map, filings retries, and the data job pulling worker print history. Merged as d334640. |
| 7:38 PM | d040c49 [GH] | `data.yml` falls back to the Heroku URL when `vars.WORKER_URL` is unset |
| 8:11 PM | 7588f24, e1f86a7 | **Custom domain:** a configurable base path, with the site served from the root of **tradehaxai.tech** (F1). Merged as 5904011. DNS: Namecheap domain → Cloudflare zone → Pages A records, `www` CNAME to `darkmodder33.github.io`, HTTPS enforced. |

**Evening: Batch A (from `tradehax-next-batch-spec.md`, prepared at 8:45 PM)**

| Time | SHA | Item |
|---|---|---|
| 8:50 PM | 23aa2bb | **F6** worker `/v1/bars` (Alpaca SIP) and `/v1/chain-summary`, plus a shared chain cache (less reliance on `proxy.cors.dev`) |
| 8:53 PM | d45c3f5 | **A1** Pro Chart (lightweight-charts, studies, gamma overlays) |
| 8:55 PM | fdbc007 | **A3** Strategy builder on the delayed chain |
| 8:57 PM | 36ac6b1 | **A4** IV rank math and an append-only IV history |
| 9:01 PM | 34f108f | **A5** real screener on the Nasdaq universe (the fake preview rows are gone) |
| 9:02 PM | df4bf16 | **A2** backtest lab with next-open fills |
| 9:03 PM | 44cfe1e | **A6** browser-only portfolio and simulated paper book |
| 9:05 PM | 957576e | **A7** grouped nav and an installable PWA shell |
| 9:05 PM | 83e3132, 828ffb0 | **F2** sitemap, robots, a share card, and OG and Twitter fields |
| 9:06 PM | 3faf72d, 74baec2 | **F3** dataset age and market-closed chip. **F4** one `PanelState` for every state. |
| 9:07 PM | 0753d0e | **F8** nightly datasets widened to the liquid universe. Merged as 9324f56. |
| 9:36 PM | 9a822b6 [GH] | **Fix:** the static export **hung** on the chart page and the chain web worker. Added a client chart loader, and split `cboe-parse.ts` to break an import cycle. |
| 9:43 PM | 5a87a14 | **Fix:** Alpaca bars returned an empty "today" window. Now sends a padded start with `sort=desc`, and BRKB becomes BRK.B. Merged as 12ccec9. |
| 9:46 PM | 338bfe5 [GH] | **Fix:** typecheck picked up the generated chain worker copied into `out/`. Excluded it in tsconfig. |

Verification: data runs on schedule succeeded every weekday from Nov 16 through Nov 21, each followed by a successful Pages `workflow_run` deploy.

## Sun 2026-11-22: Batch B and fine-tuning (F5, F9–F16)

| Time | SHA | Item |
|---|---|---|
| 12:48 PM | c9a3efa | **F12** every displayed number goes through the shared formatters |
| 12:49 PM | 0487a3e | **F5** one chart theme for trails, tide, and the sparkline |
| 12:49 PM | 2fc1d0b | **F9** tabbed ticker hub with a watchlist star |
| 12:50 PM | 34061b8 | **F10** mobile tables and controls |
| 12:50 PM | 4149921 | **F11** ▲/▼ glyphs and signs for up and down (color-blind safe) |
| 12:50 PM | f5b6dab | **F13** `/status/` and an expanded `/about/` |
| 12:51 PM | ae8689d | **F14** worker GET caching, 60/min rate limit on heavy routes, history warm on boot |
| 12:51 PM | 5d0fce7 | **F15** named, shareable workspace grids |
| 12:53 PM | 5e6835f | **F16** NOTICE, lint in CI, a first-load JS budget. **LICENSE deferred by Mike.** |
| 12:54 PM | 52433e7 | **B1** unusual-activity score and the contract page `/c/?occ=` |
| 12:54 PM | 4109544 | **B2** earnings implied move, stored only when a chain was observed |
| 12:55 PM | d9c5abe | **B3** relative-strength map and correlation matrix (`/rotation/`) |
| 12:55 PM | 0c3ac47 | **B4** `/macro/` from public FRED CSV |
| 12:55 PM | f75e33d | **B7** 13F info tables and insider cluster buys |
| 12:56 PM | aa56fa7 | **B6** web push that stays off until VAPID and Cloudflare KV keys exist |
| 12:56 PM | 12da5a1 | **B5** in-browser Python lab (Pyodide, loaded on request) |
| 1:03 PM | 325770b | **Fix:** Turbopack stalled on the production build. `npm run build` is now **`next build --webpack`**. |
| 1:04 PM | 93a7bbb | **Fix:** the 350 KB budget blocked deploys, because Next's runtime alone is bigger. Raised to 600 KB, warning only unless `BUDGET_STRICT=1`. Merged as 052ddd7. |
| 1:09 PM | 6061596 [GH] | **Fix:** lint errors (contract-detail state init, PostCSS named export) failed the Pages build |

Verification: Pages push run 45053478641 ✅, data dispatch 45053758950 ✅, Pages `workflow_run` 45054333266 ✅. The worker was redeployed to Heroku.

## Mon 2026-11-23: Batch C (news engine, SEO, social, monetization slots)

Goal (Mike): a site that writes high-interest stock news on its own, ranks in search, posts to social, and earns enough to justify the subscription. Everything stays free.

| Time | SHA | Item |
|---|---|---|
| 1:19 PM | 685db2c | **C0** Cboe delayed option quotes started returning **403**. Added a fallback chain: Cboe with browser headers → Alpaca indicative → Yahoo options. The worker and jobs report which feed answered. |
| 1:26 PM | bd71a90 | **C1** deterministic story engine (`scripts/news/engine.mjs`). No model, thresholds only, 9 story types. |
| 1:30 PM | 06ec06e | **C2** pre-rendered `/news/` pages, ticker and type hubs, RSS and Atom, a Google News sitemap, OG card PNGs (satori and resvg), and IndexNow |
| 1:32 PM | 4df2e96 | **C3** social posting to X, Telegram, and Discord from the data job, with a ledger, a cap, and a dry run |
| 1:33 PM | 0c2a834 | **C4** AdSense, affiliate, newsletter, and Search Console slots that render nothing until configured. Merged as 484c532. |
| 1:39 PM | b10984d [GH] | `social.yml` manual dispatch (`dry_run`, `cap`, `platforms`), plus `SOCIAL_PLATFORMS` filtering. Logs never print secrets. |
| 1:46 PM | 778595c [GH] | **Fix:** the ledger only lived in the runner, so a story could be re-sent. It is now **persisted on the `data` branch** (`social.yml` has `contents: write` and a commit-and-push with rebase retries). `seed-ledger.mjs` records the Discord post that already went out. checkout and setup-node moved to **v7** (Node 24 runtime). |

**Social rollout, Nov 23**

| Time (ET) | Event |
|---|---|
| 1:28 PM | `DISCORD_WEBHOOK_URL` secret set |
| 1:39 PM | Pages deploy 45240712367 ✅ (b10984d) |
| 1:42–1:43 PM | social runs 45241301003 and 45241466026 ✅. **First Discord post** (SECTORS rotation 2026-11-16). |
| 1:46 PM | Pages deploy 45241910821 ✅ (778595c). Dry-run social 45241987813 ✅. v7 actions resolve, and the ledger skip works. |
| 2:51 PM | `TELEGRAM_BOT_TOKEN` set through `gh` (device login as DarkModder33). Bot @hackavellibot. |
| ~3:00 PM | Mike created the Telegram channel "Intel", public link `t.me/tradehsxintel` (a typo of `tradehaxintel`), and made the bot an admin |
| 3:03 PM | `TELEGRAM_CHAT_ID` set (the numeric id, so it survives a rename) |
| 3:07 PM | social run **45255968344** ✅. **First Telegram post verified.** Ledger now reads `SECTORS|rotation|2026-11-16 → [discord, telegram]`. |

Live checks (3:15 PM ET, through `curl --resolve`): `/`, `/news/`, `/news/feed.xml`, `/news-sitemap.xml`, `/sitemap.xml`, `/robots.txt`, `/data/manifest.json`, `/status/`, and `/flow/` all returned 200. Worker `/health` showed `ok:true`, `alpaca:true`, 51 symbols, 15-minute-delayed Alpaca prints with Cboe quotes.

**Open at end of day:** no scheduled `data` run had fired yet on Nov 23, so the `data` branch has no `news/stories.json` and the site shows the 9 seed stories. X keys, push keys, monetization IDs, Search Console, backporting b10984d and 778595c to Origin, and the MIT license (deferred) are all still open. See [HANDOFF §7](HANDOFF.md#7-pending-and-next-tasks).

**Scheduler and P0 audit fixes, Nov 23 (evening)** — full audit in `/workspace/tradehax-audit.md` on the Grok Bot box. All commits are GitHub-only and **need an Origin backport**.

| Time (ET) | SHA | Change |
|---|---|---|
| 3:24 PM | — | Manual data run 45259066540 ✅: first `news/stories.json` on `data` (10 stories), news sitemap 0 → 10, 8 stories posted to Telegram and Discord |
| 3:34 PM | 0b704d3 | Crons moved to odd minutes; `worker-cron/` Cloudflare Worker **tradehax-cron** (free cron, `17,47 12-22 * * 1-5` and `21 13 * * 6` UTC) dispatches `data.yml` when no run started in the last 25 min. Secret `GH_TOKEN` on the Worker. |
| 4:00 PM | 67b2003 | `/chart/` crashed (lightweight-charts cannot parse `oklch()`); chart colours are hex |
| 4:00 PM | c00646c | `/flow/history/` defaulted to 2026-11-13 (always 0 prints); now today in New York |
| 4:00 PM | 9e7daa1 | Lint: named default export in the cron Worker |
| 4:00 PM | c35ce67 | Short interest frozen on 2026-08-14 (rolling 90-day FINRA window), FTD file hard-coded (walk back to newest SEC half-month), FRED all timing out (plain UA), `technicals` job wired into `JOBS`, failed sources keep the last good file, screener DTC field |
| 4:00 PM | d07d301 | Stories keep sentence order, readable ET stamps, no internal wording, max 3 per type per run, stale short rows skipped, seed stories merged so posted URLs stay live |
| 4:00 PM | 5d87809 | News hubs for every type and universe ticker (empty ones noindex); RSS/Atom plain links |
| 4:00 PM | 7d47121 | Doubled titles fixed, per-route canonical, keyword home title |
| 4:00 PM | 8385100 | Dataset tables formatted per file (insiders, Congress, 13F, ETF flows, calendar, seasonality), Polymarket volume |
| 4:04 PM | 74106d8 | `finite(null)` was 0, producing three bogus "+5 point" Treasury stories; fixed and retracted via `content/news/retracted.json` |
| 4:04 PM | 6a49c95 | Social only posts stories from the last 36 h (`SOCIAL_MAX_AGE_HOURS`) |
| 4:07 PM | — | Data run 45266075011 ✅ (2m14s, was 6m34s): 51 technicals, shorts settled 2026-10-30, all 13 FRED series, 25 stories, news sitemap 16 |

**Premium push, Nov 23 (late afternoon)**: Mike approved this push and the Discord cleanup. All commits are GitHub-only and **need an Origin backport**, in this order.

| Time (ET) | SHA | Change |
|---|---|---|
| 4:17 PM | 647d0dc | Discord posts use `?wait=true`. The ledger records `messages[storyId][network] = messageId` for Telegram and Discord, so a bad post can be deleted by id. The 3 false Treasury posts on Discord were sent before this change and have no ids, so **Mike deletes them by hand**. Telegram 14–16 were deleted. |
| 4:21 PM | aca34c1 | Day change on the desk and pop-out: the percent was multiplied by 100 twice (SPY showed ±6–7%), and the move was measured bar to bar. It is now measured against the prior NY-session daily close (`withSessionChange`). |
| 4:31 PM | 1af13cd | Premium shell: sticky blurred nav, ⌘K command palette that also opens tickers, mobile drawer and bottom nav, home hero, market strip (SPY/QQQ/IWM/DIA/TLT/GLD), top stories, and skeleton, empty and error states. 390px overflow went from 302px to 0. |
| 4:37 PM | 55364ee | Congress trades parsed from House PTR PDFs (`pdftotext -layout`, last 120 days, at most 160 docs, cached by docId). Party comes from congress-legislators. `/congress/` page, and Congress trades on each ticker page. Senate eFD is not parsed (agreement cookie). |
| 4:42 PM | 0b01476 | Event-triggered stories: flow spikes (≥2.5× the 5-session average and ≥250k contracts), gamma flips (|net GEX| ≥ $50M), and insider buying clusters (shares and price > 0, within 14 days). `options-history.json` holds a daily options row. `validateStory` plus an input-age gate (36 h) refuse bad stories and log them. Short-interest jumps use the existing `short` type and pass through the same gate. |
| 4:46 PM | f40a82c | GEX heatmap (strike × expiry, labeled, with the flip level) on `/gex/`. The intraday tide chart is an SVG with ET axes, sliced to the latest session. |
| 4:51 PM | 9a924bb | Earnings implied vs actual: Nasdaq report dates and EPS surprise, worker daily closes (close before → first close after the report, which covers both BMO and AMC), and implied from the ATM straddle (Cboe live within 14 days, then Alpaca historical option bars). `/earnings/` has upcoming and history tables. Stories only run when the reaction closed in the last 3 days. |
| 4:54 PM | c3e47f9 | Earnings story wording: ± implied, states the straddle source and expiry, and drops the stale "not backfilled" line. The WMT story went out at 4:53 PM ET with the old wording. Its numbers are correct. |

Data run 45273858568 ✅: congress 1002 rows, earnings-moves 128 rows (32 names, all with an implied), 6 upcoming. Before and after screenshots are on the box in `/workspace/tradehax-shots/{before,after}/`.

**v2: menus, redesign, alerts vs news, Nov 23 (evening)**: from Mike's feedback that the site was cluttered, the menus stayed open, and the news read like templated blurbs. All commits are GitHub-only and **need an Origin backport**, in this order.

| SHA | Change |
|---|---|
| 3433b80 | Menus: one state machine (`src/lib/nav/menu-state.ts`) for the dropdowns, the mobile drawer and ⌘K. Each closes on outside click, Escape, route change and item select. Only one is open at a time. Hover intent (90 ms open, 180 ms close) on desktop, tap on touch, `aria-expanded` on every trigger, and animated panels. Nav regrouped into Markets, Flow, Options, Research, News, Alerts. Flat near-black palette. The old `/alerts/` rules page moved to `/alerts/rules/`. |
| d3b48a0 | Alerts: `src/lib/alerts/feed.ts` (9 types, validation gate, merge with first-seen times), `scripts/alerts/generate.mjs` builds `data/alerts.json`, the `/alerts/` page has filters and refreshes the tape from the worker every 30 s, and `scripts/social/alerts.mjs` posts one-liners to Telegram and Discord (5 per run, 30 per day, 2 per type, tape only at $1M or more, deduped as `alert:<id>` in the ledger, with message ids). |
| 5afa3ce | Redesign: home is a hero line, a market strip bar, alerts, top stories, net premium leaders and dealer gamma. The signal desk moved to `/desk/`. Flat page frame, source lines replace badge pills, the ticker page gets an alerts column, quieter form controls, and touch targets are scoped to controls. |
| 7ad5a32 | News: `scripts/news/desk.mjs` writes movers, sector rotation, earnings recaps and options positioning, each with a why-headline, lede, context, data table and what-to-watch, behind a substance gate plus `validateStory`. The templated types (short interest, FTD, OI, IV, macro) are left to alerts. Older stories stay online under "Earlier desk notes". |
| b1661a3 | The alert job reuses the news job's bars (the worker allows 60 requests a minute per IP), with one retry after a 429. |

Data run 45287777424 ✅: 6 desk stories, 52 alerts, 4 desk stories and 2 alert one-liners posted to Telegram (24–29) and Discord. Menu checks: 13/13 pass live (`/tmp/crawl/menus.mjs`). Screenshots are in `/workspace/tradehax-shots/v2/{before,after}/`.

## Mon 2026-11-30: flow-spike hotfix and the TradeHax AI launch build [GH]

| Time | SHA | Change |
|---|---|---|
| 5:00 PM | 1adebe7 | **Fix:** flow-spike stories and options alerts compared today's full chain with sessions captured from the partial fallback, so ordinary days read as 50–600× spikes. Comparisons now use full-chain sessions only. The 12 false Nov 30 flow stories were retracted and the same-day alerts dropped. The Telegram and Discord posts they produced are still up, pending Mike's approval to delete. |
| 5:51 PM | faeba40 | **Brand:** TradeHax AI icon mark and wordmark (SVG, dark and light), favicon, app icons and manifest, header and footer lockups, a desk byline on every article, 1200×630 share images with the logo for every story, and `docs/BRAND.md`. |
| 5:51 PM | 50dfacd | **Shell:** glass-card visual system, hero ("Start Free", "View Live Flow"), trust strip, nav groups Markets / Flow / Intelligence / Research / Community / Plans, My Desk for returning visitors, floating Ask AI. Menu state machine from 3433b80 unchanged. |
| 5:51 PM | 619f738 | **Intelligence:** Smart Money Score (6 rules, 100 points, checklist and summary on every flow alert), client-side filters in the URL, off-exchange print alerts, Market Pulse, six-factor ticker rating, `data/intel-history.json` and `data/ai-context.json` written by every data run. |
| 5:51 PM | 024fc1c | **Gamma:** interactive GEX by strike, gamma flip and wall map, dealer hedging simulator. Pulse on `/tide/`. |
| 5:51 PM | 3e0c9eb | **News:** AI Takeaways box, build-time story graphics, AdSense (env-driven, lazy, labeled, CLS-safe: in-article, mid-article, end-of-article; `ads.txt` from the client id). |
| 5:51 PM | 9969702 | **Ticker pages:** static `/ticker/SYM/` for the 51 covered names (price chart, rating, technicals, flow, options, gamma, dark pool, insiders, Congress, earnings, news, similar), `/tickers/`, sitemap. **Search** with plain-English routing. |
| 5:51 PM | 7e0448b | **Retention and AI:** `/watchlist/`, `/journal/`, `/outlook/`, `/plans/` (free during beta, no prices), `/community/`, `/learn/`, the rewritten `/about/methodology/`, and `/terminal/` on the `tradehax-ai` Cloudflare Workers AI Worker (6 per minute per IP, 300 answers per day, rules-based fallback). |
| 5:51 PM | 00c58ea | Feeds carry the TradeHax AI name. |

Checks before the merge: lint and `tsc` clean, vitest 76 files / 250 tests, `worker-ai/test.mjs`, build with the bundle budget (home first-load JS 550 KB of 600 KB), internal links 178 pages / 0 broken, and 1280 + 390 screenshots of every route (`/workspace/tradehax-shots/launch/`).

**Merge and follow-ups (Nov 30 evening)**

| Time | SHA | Change |
|---|---|---|
| 6:09 PM | b2f5eb1 | Mobile fix: the key-numbers table on older stories made phones scroll sideways (27 px). It now scrolls in its own box, and As of shows a New York date. |
| 6:09 PM | ba0f4f5 | **Merge `feat/launch` into `main`.** Pages run 46534061893 ✅. |
| 6:10 PM | e33b2d6 | Pages builds the AI digest (`ai-context.json`) when the data branch does not have one yet, so the terminal works before the first data run on the new code. Run 46534187600 ✅. |
| 6:16 PM | 06057c0 | Alerts reserve one screen of height for the live feed. Lighthouse CLS on `/alerts/` went from 0.153 to 0.025. Run 46535196452 ✅. |
| 6:20 PM | 80fa879 | AI analyst: a single grounded prompt that explains moves from the data instead of refusing, and strips a leaked `DATA` label. Run 46535783123 ✅. |
| 6:31 PM | bf02905 | AI analyst: the prompt says what long and short dealer gamma mean, because the 8B model was contradicting the data. |
| 6:33 PM | 3d78d4e | AI analyst: the first 60 answers a day use Llama 3.3 70B, the rest Llama 3.1 8B. That is about 9,000 of the 10,000 free daily neurons. The Worker was redeployed through the Cloudflare API at 6:32 PM ET, after the API returned 500/503 errors for about 10 minutes. |

Live checks (`curl --resolve tradehaxai.tech:443:185.199.108.153`): every route returns 200, the sitemap has 51 `/ticker/` URLs, `/data/ai-context.json` is served, `/ads.txt` returns 404 while AdSense is unset, and the AI Worker answers the site origin and returns 403 to any other origin.

**Retracting the false posts (Nov 30, 7:29 PM ET, approved by Mike)**

The new `retract-posts.yml` workflow and `scripts/social/retract.mjs` take ledger keys and delete those posts through the repo secrets. A dry run went first (run 46545525944), then the real run (46545581379). It deleted the 12 false flow stories and 10 flow-spike alerts from Nov 30: **22 of 22 on Telegram and 22 of 22 on Discord, with no failures.** No correction was posted. The ledger (data commit 71e0812) keeps the keys in `posted`, so nothing reposts, and adds a `retracted` entry with the time and reason. The matching site stories were already removed in 1adebe7.

**Monetization: Free + Pro (Nov 30, night), branch `feat/monetization`, approved by Mike**

| Time (ET) | SHA | Change |
|---|---|---|
| 9:40 PM | cb9e109 | **Billing API** `worker-api/`: Cloudflare Worker `tradehax-api` with D1 `tradehax-accounts` (users, subscriptions, processed Stripe events, one-time login tokens, AI usage). Stripe Checkout (subscription, 7-day trial, card always collected, terms and first charge in the submit text), signature-verified webhooks (idempotent, out-of-order safe), Customer Portal sessions, sign-in from the completed Checkout, one-time device links, optional Resend email links and trial-ending email, sign out everywhere. Idempotent `scripts/stripe-setup.mjs` and `scripts/deploy-payload.mjs`. 33 tests with Stripe fixtures on a real SQLite D1 shim. |
| 9:40 PM | 1b8079f | **AI analyst:** free visitors get 5 answers per UTC day (D1 counter keyed by a hashed IP), Pro members unlimited with a 200/day fair-use ceiling; the last 60 of the 300 daily model answers are reserved for Pro. |
| 9:40 PM | fb6d462 | **Site:** `/plans/` (monthly/annual toggle, Free / Pro / Elite coming soon, honest comparison table, trial disclosure with the exact charge date, FAQ + FAQPage JSON-LD), `/account/` (status, trial end and first charge, Manage billing, device link, sign out), Pro gates (live tape, score filter/sort, gamma simulator + heatmap, alert-rule notifications, AI cap), Go Pro / Pro button in the nav, Pro is ad-free (slots not rendered, `data-plan="pro"` CSS before paint). |
| 9:40 PM | c73fbda | **Legal:** Terms of Service, Privacy Policy, Refund & cancellation policy, Not investment advice; footer links on every page and links beside the checkout button. |

Cloudflare (through the connector, Nov 30 ~9:20–9:35 PM ET): created D1 `tradehax-accounts`, applied `worker-api/src/schema.sql`, deployed `tradehax-api` (workers.dev enabled) and redeployed `tradehax-ai` with the D1 binding, and generated one shared `SESSION_SECRET` inside Cloudflare for both (never printed). Stripe is not connected yet: `/health` reports `billing:false`, `/v1/checkout` answers 503, and `/plans/` shows "Checkout opens soon".

Checks: lint clean, `tsc` clean, vitest 81 files / 289 tests, `worker-ai/test.mjs`, build (home first-load JS 550 KB of 600 KB), internal links 183 pages / 0 broken, headless `gating.mjs` 31 runs (free, billing-on and mocked-Pro, 1280 and 390): no page errors, no sideways scroll, free shows the locks and 3 ad slots per article, Pro shows no locks and 0 ad slots, and the mocked Checkout round trip lands on `/account/` signed in as Pro.

**README rewrite (Nov 30, ~11 PM ET), approved by Mike ("Create up to date readme")**

`README.md` rewritten to be current as of Nov 30: product overview and live URLs, a status table, the launch-build features and every route, a mermaid architecture diagram (Pages static export, `data.yml` / `social.yml` / `retract-posts.yml`, the `data` branch, the Heroku worker, the Cloudflare Workers `tradehax-cron`, `tradehax-ai`, `tradehax-api` and D1 `tradehax-accounts`), monetization (AdSense ids, Free vs Pro, billing off until the two Stripe secrets are set on `tradehax-api`, the webhook URL), social status, every secret and variable by name only, local dev / build / test / deploy commands, known gaps and roadmap, and links to the other docs. `docs/HANDOFF.md` §3 now shows the AdSense variables as set and lists the Cloudflare Worker secrets by name; §7 tasks 4 and 17 are updated. Re-checked: `gh variable list` (2 set), `gh secret list` (5 set), `/ads.txt` served, `tradehax-api /health` → `billing:false`. Docs only; no code changed.

## Tue 2026-12-01: live pre-market and after-hours quotes

**Bug (reported by Mike 9:27 AM ET):** `/ticker/AAPL/` showed **$354.00 −1.27%** in pre-market. That was Monday Nov 30's close and Monday's change, from the Nasdaq screener row baked in at the 9:19 AM ET data run, shown with no label. The real pre-market quote at 9:28 AM ET was **$351.03 −0.84%** (Nasdaq real-time; Yahoo agreed on the $354.00 close and $358.54 prior close). The rating text on the same page said "Price 351.85", which was the Cboe delayed spot from the options job. So the headline and the rating used two different static sources, and neither one was live.

**Root cause:** ticker pages are a static export. The headline price was a build-time value from the data run, with no client-side quote and no session awareness. Pre-market and after-hours trades were never fetched.

| Time (ET) | SHA | Change |
|---|---|---|
| 9:34 AM | cddae87 | **Live quotes.** New Cloudflare Worker `tradehax-quote` (`worker-quote/`): `GET /v1/quote?symbols=…` serves the 51 covered tickers only. It uses the keyless Nasdaq quote API (real-time last sale, pre-market 4:00–9:30 and after-hours 16:00–20:00 ET) with a Yahoo chart fallback (pre/post 1-minute bars), a 20 s edge cache, and CORS limited to tradehaxai.tech. No keys reach the browser. The official close is computed as last − netChange, because Nasdaq's 4:00 PM venue print differs from the official close for ETFs (SPY $731.66 vs $732.92). The ticker headline (`LiveQuoteHeadline`) shows the live price, change and %, a session label (Pre-market, Market open, After-hours, Market closed or At close), an "as of" time in ET, and the regular-session close beside any extended-hours price. Before the quote loads, or if it fails, the data-run price shows with a **Delayed** label. One shared 30 s poller (paused in hidden tabs) feeds all live prices. Live % change also appears on `/tickers/`, on Similar names, and on home and watchlist cards. The static headline now uses the same spot as the rating, and when the live price differs the page says "Rating and commentary below use $X from the <time> data run". |
| 9:37 AM | fd7867e | The Worker keeps a 15-minute last-good copy and marks it `stale` when both sources fail, and the UI labels it delayed. `/health?probe=1` checks both upstream sources. Docs. |

| ~9:45 AM | (this commit) | **Fix:** a 51-symbol request (the `/tickers/` page) returned HTTP 500 because free-plan Workers allow 50 subrequests per request. The Worker now takes at most 8 symbols per request (worst case 5 subrequests each), the client sends 8-symbol chunks in parallel, and a failing symbol no longer fails the whole response. |

Cloudflare (through the connector): deployed `tradehax-quote` at `https://tradehax-quote.mike-flaherty.workers.dev` (workers.dev on, no bindings, no secrets). Verified live at 9:36–9:37 AM ET in headless Chrome, desktop and mobile, with no console errors: AAPL showed **$351.44 −2.56 (−0.72%) · Market open · as of 9:36 AM ET**, and at 9:37 AM ET Nasdaq read $351.435 −0.72% and Yahoo $351.39. SPY showed $734.56 +0.22% against the official close of $732.92. The market had opened by the time this deployed, so the pre-market and after-hours views were checked against Nasdaq's 9:28 AM pre-market payload in unit tests and in a headless run with mocked responses (`/workspace/tradehax-shots/extended-hours/`).

Checks: `tsc` clean, eslint 0 errors, vitest 81 files / 296 tests (new `src/lib/live/quote.test.ts`), `node worker-quote/test.mjs`, Pages deploy run 46668995556 green.

Not changed: the `data.yml` schedule. The headline no longer depends on it. Ratings, technicals and commentary still come from the data runs (first run 7:13 AM ET).
