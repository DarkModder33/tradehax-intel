# TradeHax worker

Always-on process for option flow, market tide, alerts, NOPE, and off-exchange prints. It serves JSON to the static site, which reads its origin from `NEXT_PUBLIC_WORKER_URL` at build time.

## What it does

- Every `CHAIN_POLL_SEC` (120) it pulls a rotating `CHAIN_BATCH` (8) of `UNIVERSE` or `WORKER_SYMBOLS` (about 50 liquid names by default) straight from `cdn.cboe.com`. The quotes set bid/ask side and delta. Without Alpaca keys, the volume change between two snapshots becomes an inferred print.
- With `ALPACA_KEY_ID` and `ALPACA_SECRET`, every `ALPACA_POLL_SEC` (60) it pulls 15-minute-delayed OPRA trades for the most active `WATCH_CONTRACTS` (400) contracts, plus anything trading above open interest. These are individual prints with exchange and condition codes, so ISO sweeps, blocks, and multi-leg trades are flagged. It also pulls SIP stock trades and keeps TRF (exchange `D`) prints of at least `OFFEX_MIN_NOTIONAL` ($1M).
- On start it backfills the last `BACKFILL_MIN` (30) minutes of the current or most recent session. Flow/dashboard state remains in memory.
- Optional research capture stores timestamped Alpaca OPRA NBBO quotes and trades in SQLite. Enable it with `OPTIONS_RESEARCH_ENABLED=true` and set `OPTIONS_RESEARCH_DB` to a persistent-volume path; capture remains off without an explicit database path. Historical events retain exchange timestamps, local receive timestamps, quote venues/conditions, and the timestamp of any attached Cboe Greeks/spot context. Context is attached only when its timestamp is not later than the option event, to avoid look-ahead.
- Research routes require a strong `OPTIONS_RESEARCH_API_TOKEN` and an `Authorization: Bearer <token>` header; responses are marked `no-store`. `/v1/research/status` reports capture and storage status. `/v1/research/history?symbol=SPY&start=<ISO>&end=<ISO>` replays up to 5,000 stored quote/trade rows. `/v1/research/labels?symbol=SPY&horizonSec=60&commissionPerContract=0.65` builds directional labels from entry/exit NBBO sides; `/v1/research/report` adds data-quality counts, expanding-window walk-forward accuracy, macro-F1, log loss, Brier score, and a majority-class baseline. Reports use up to the latest 5,000 quote events and require at least 100 training examples per fold.
- These routes are research-only: no probabilities are served to the scalp dashboard or execution API. The feed is delayed (about 15 minutes), so it cannot support next-tick claims. Labels use a configurable commission estimate; exchange fees, market impact, and slippage beyond quoted size are not modeled.

## Routes

`/health` and `/v1/health`, `/v1/flow` and `/v1/interval` (`?symbol=&minPremium=&flag=sweep|block|multileg&limit=`), `/v1/alerts`, `/v1/tide`, `/v1/top-net-impact`, `/v1/hot`, `/v1/ticker/:symbol`, `/v1/history?date=&symbol=`, `/v1/netflow/:symbol`, `/v1/nope/:symbol`, `/v1/offex` (`?symbol=&limit=`), `/v1/bars/:symbol?tf=1Min|5Min|15Min|1Hour|1Day&limit=` (Alpaca SIP, 60s cache, max 2,500), `/v1/chain/:symbol`, `/v1/chain-summary/:symbol` (gamma, max pain, expected move, term structure), `/v1/news?q=`, and `/v1/stream`. CORS allows each origin in `ALLOWED_ORIGIN` (comma separated). The default covers tradehaxai.tech, www, and the github.io project site. Set `UNIVERSE` to override the default list of about 50 names. `CHAIN_BATCH` (8) and `STOCK_BATCH` (10) stagger the polls.

## Deploy

The worker imports shared code from `../src/lib`, so it is bundled with esbuild into `dist/server.mjs` and only `Procfile`, `package.json`, and `dist/` are shipped.

- Heroku: `worker/deploy-heroku.sh <app>` with `HEROKU_API_KEY` set. Use a Basic dyno; Eco sleeps. Config vars: `ALPACA_KEY_ID`, `ALPACA_SECRET`, `ALLOWED_ORIGIN=https://tradehaxai.tech,https://www.tradehaxai.tech,https://darkmodder33.github.io`, `NODE_ENV=production`. Heroku's local filesystem is ephemeral; do not rely on the default SQLite path for durable research history.
- Azure: the same bundle and `node dist/server.mjs` on a B1s Linux app, with the same settings. Mount persistent storage and set `OPTIONS_RESEARCH_DB` to its path before enabling capture.

Never put the Alpaca keys in the static site.
