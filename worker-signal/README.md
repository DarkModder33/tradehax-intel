# tradehax-signal

Walk-forward factor desk for [tradehaxai.tech](https://tradehaxai.tech).

`GET /v1/desk?symbol=NVDA` returns a next-session lean, an 80% noise cone, expert weights, and the hit rate from replaying recent daily bars. There is no master equation and no accuracy promise. The hit rate is the replay.

Deployed as the Cloudflare Worker `tradehax-signal`.

```bash
node worker-signal/test.mjs NVDA
npx wrangler deploy
```

Health: `https://tradehax-signal.mike-flaherty.workers.dev/health`
