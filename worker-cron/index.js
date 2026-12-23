// tradehax-cron: backup trigger for the data workflow + optional Discord alerts.
// Secrets: GH_TOKEN (actions:write). Optional: DISCORD_WEBHOOK_URL for alert posts,
// DISCORD_TEST_TOKEN for an authenticated manual test.
const REPO = "DarkModder33/tradehax-intel";
const WORKFLOW = "data.yml";
const RECENT_MIN = 25;
const SITE = "https://tradehaxai.tech";
const WORKER = "https://tradehax-intel-worker-bf2f623ce81a.herokuapp.com";

async function gh(env, path, init = {}) {
  return fetch(`https://api.github.com/repos/${REPO}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${env.GH_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "tradehax-cron",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
}

async function tick(env, reason) {
  if (!env.GH_TOKEN) return { ok: false, action: "no-token" };
  const res = await gh(env, `/actions/workflows/${WORKFLOW}/runs?per_page=5`);
  if (!res.ok) return { ok: false, action: "list-failed", status: res.status };
  const { workflow_runs: runs = [] } = await res.json();
  const cutoff = Date.now() - RECENT_MIN * 60_000;
  const recent = runs.find((r) => Date.parse(r.created_at) >= cutoff || r.status === "queued" || r.status === "in_progress");
  if (recent) return { ok: true, action: "skip", reason, recent: { id: recent.id, event: recent.event, status: recent.status, created: recent.created_at } };
  const d = await gh(env, `/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main" }) });
  return { ok: d.status === 204, action: "dispatched", reason, status: d.status };
}

function money(n) {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(abs / 1e3).toFixed(0)}K`;
  return `$${abs.toFixed(0)}`;
}

/** Primary alert surface: Discord channel via incoming webhook (UW/Cheddar style push). */
async function postDiscord(env) {
  if (!env.DISCORD_WEBHOOK_URL) return { discord: "skipped-no-webhook" };
  const lines = [];
  try {
    const gexRes = await fetch(`${WORKER}/v1/chain-summary/_SPX`, { cf: { cacheTtl: 120 } });
    if (gexRes.ok) {
      const gex = await gexRes.json();
      const lv = gex.levels || {};
      lines.push(
        `**SPX GEX** spot **${Number(gex.spot).toFixed(2)}** · flip **${lv.flip != null ? Number(lv.flip).toFixed(0) : "n/a"}** · put wall **${lv.putWall ?? "n/a"}** · call wall **${lv.callWall ?? "n/a"}**`,
      );
      lines.push(`Regime: ${lv.regime || "n/a"} · [Open SPX](${SITE}/spx/) · [Command](${SITE}/command/?t=SPY)`);
    }
  } catch (e) {
    lines.push(`SPX GEX fetch failed: ${String(e).slice(0, 80)}`);
  }
  try {
    const alertsRes = await fetch(`${SITE}/data/alerts.json`, { cf: { cacheTtl: 60 } });
    if (alertsRes.ok) {
      const body = await alertsRes.json();
      const alerts = (body.alerts || [])
        .filter((a) => a.sentiment === "Bullish" || a.sentiment === "Bearish")
        .filter((a) => (a.amount || 0) >= 5_000_000)
        .slice(0, 5);
      if (alerts.length) {
        lines.push("");
        lines.push("**Top prints**");
        for (const a of alerts) {
          lines.push(`• **${a.ticker}** ${a.sentiment} ${a.label || a.type} ${money(a.amount || 0)} — ${a.value || ""}`.slice(0, 180));
        }
        lines.push(`[All alerts](${SITE}/alerts/?sort=score)`);
      }
    }
  } catch {
    /* site data optional */
  }
  if (!lines.length) return { discord: "empty" };
  const content = lines.join("\n").slice(0, 1900);
  const res = await fetch(env.DISCORD_WEBHOOK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content, username: "TradeHax Signal Desk" }),
  });
  return { discord: res.ok ? "posted" : `fail-${res.status}` };
}

const handler = {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const data = await tick(env, `cron ${event.cron}`);
        const disc = await postDiscord(env).catch((e) => ({ discord: String(e).slice(0, 80) }));
        console.log(JSON.stringify({ ...data, ...disc }));
      })(),
    );
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        repo: REPO,
        workflow: WORKFLOW,
        hasToken: Boolean(env.GH_TOKEN),
        discord: Boolean(env.DISCORD_WEBHOOK_URL),
      });
    }
    if (url.pathname === "/v1/discord-test" && request.method === "POST") {
      // CORS is not authentication. Never let a public caller trigger a webhook post.
      // With no dedicated test token configured, disable only the manual route.
      if (!env.DISCORD_TEST_TOKEN) return Response.json({ error: "not found" }, { status: 404 });
      if (request.headers.get("Authorization") !== `Bearer ${env.DISCORD_TEST_TOKEN}`) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      const result = await postDiscord(env);
      return Response.json(result);
    }
    return new Response("tradehax-cron", { status: 404 });
  },
};

export default handler;
