// Appends today's Market Pulse and per-ticker ratings to data/intel-history.json, one row per
// New York session (the last run of the day wins). This is the logged history that any
// accuracy figure on the site must come from.
// Run with: node --experimental-strip-types scripts/intel/log.mjs
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { computeSnapshot } from "../../src/lib/intel/snapshot-core.ts";

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

function nyDay(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

const round = (value, digits = 2) => (typeof value === "number" && Number.isFinite(value) ? Number(value.toFixed(digits)) : null);

/** Compact, model-ready digest of the site's data for the AI analyst Worker (about 40 KB). */
export function aiContext({ snap, alerts, earnings, stories, now }) {
  const { bundle } = snap;
  const tickers = {};
  for (const [symbol, info] of Object.entries(snap.info)) {
    const rating = snap.ratings[symbol];
    const tech = bundle.technicals?.rows?.[symbol] ?? {};
    const days = (bundle.options?.stale ? [] : bundle.options?.series?.[symbol] ?? []).filter((day) => day.netGex != null);
    const last = days.at(-1);
    if (!rating && !last) continue;
    tickers[symbol] = {
      name: info.name,
      sector: info.sector,
      price: round(info.change != null ? info.quotePrice : info.price),
      change: round(info.change),
      rating: rating?.rating ?? null,
      label: rating?.label ?? null,
      reasons: (rating?.factors ?? []).map((factor) => `${factor.label} ${factor.value >= 0 ? "+" : ""}${factor.value.toFixed(2)}: ${factor.reason}`),
      rsi14: round(tech.rsi14, 0),
      sma50: round(tech.sma50),
      sma200: round(tech.sma200),
      ret1mPct: round(tech.ret1m != null ? tech.ret1m * 100 : null, 1),
      fromHighPct: round(tech.pctFrom52wHigh != null ? tech.pctFrom52wHigh * 100 : null, 1),
      options: last ? { date: last.date, callPremium: Math.round(last.callPremium ?? 0), putPremium: Math.round(last.putPremium ?? 0), netGexPer1pct: Math.round(last.netGex), flip: round(last.flip), regime: last.regime } : null,
    };
  }
  const cutoff = now.getTime() - 3 * 86_400_000;
  const flow = alerts
    .filter((alert) => (alert.type === "sweep" || alert.type === "block" || alert.type === "darkpool") && Date.parse(alert.at) >= cutoff)
    .sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))
    .slice(0, 40)
    .map((alert) => ({ at: alert.at, ticker: alert.ticker, type: alert.type, sentiment: alert.sentiment, text: `${alert.label}: ${alert.value}${alert.detail ? `, ${alert.detail}` : ""}` }));
  const other = alerts
    .filter((alert) => ["insider", "congress", "earnings", "short", "gamma-flip", "mover"].includes(alert.type) && Date.parse(alert.at) >= now.getTime() - 7 * 86_400_000)
    .slice(0, 30)
    .map((alert) => ({ at: alert.at, ticker: alert.ticker, type: alert.type, sentiment: alert.sentiment, text: `${alert.label}: ${alert.value}${alert.detail ? `, ${alert.detail}` : ""}` }));
  return {
    generatedAt: now.toISOString(),
    note: "Digest of tradehaxai.tech data for the AI analyst. Prices about 15 min delayed at capture. Ratings are rules-based (see /about/methodology/).",
    pulse: { score: snap.pulse.score, label: snap.pulse.label, components: snap.pulse.components.map((component) => ({ label: component.label, score: component.score, reading: component.reading })) },
    tickers,
    flow,
    events: other,
    earnings: (earnings?.upcoming ?? []).slice(0, 12).map((row) => ({ ticker: row.sym, date: row.reportDate, impliedMovePct: round((row.implied ?? 0) * 100, 1), avgMovePct: round((row.avgMove ?? 0) * 100, 1) })),
    headlines: stories.slice(0, 15).map((story) => ({ day: story.day, ticker: story.ticker, headline: story.headline, dek: story.dek, url: `https://tradehaxai.tech/news/${story.day.slice(0, 4)}/${story.day.slice(5, 7)}/${story.slug}/` })),
  };
}

export async function logIntel({ dataDir, now = new Date(), keepDays = 400, log = console.log }) {
  const read = (name) => readJson(path.join(dataDir, name));
  const [technicals, options, universe, iv, ivHistory, insiders, congress, earnings, shorts, ats, alerts, manifest, previous] = await Promise.all([
    read("technicals.json"), read("options-history.json"), read("universe.json"), read("iv.json"), read("iv-history.json"), read("insiders.json"),
    read("congress.json"), read("earnings-moves.json"), read("shorts.json"), read("ats.json"), read("alerts.json"), read("manifest.json"), read("intel-history.json"),
  ]);
  const snap = computeSnapshot({ technicals, options, universe, iv, ivHistory, insiders, congress, earnings, shorts, ats, alerts, manifest });
  const day = nyDay(now.getTime());
  const history = previous?.days ? previous : { since: day, note: "One row per New York session: Market Pulse and the TradeHax Rating per ticker, with the spot used. Forward returns are measured from these spots.", days: {} };
  history.days[day] = {
    at: now.toISOString(),
    pulse: snap.pulse.score,
    components: Object.fromEntries(snap.pulse.components.map((component) => [component.key, component.score])),
    ratings: Object.fromEntries(Object.entries(snap.ratings).filter(([, rating]) => rating.rating != null).map(([symbol, rating]) => [symbol, rating.rating])),
    spots: snap.spots,
  };
  const days = Object.keys(history.days).sort();
  for (const old of days.slice(0, Math.max(0, days.length - keepDays))) delete history.days[old];
  history.since = Object.keys(history.days).sort()[0] ?? day;
  history.updatedAt = now.toISOString();
  await writeFile(path.join(dataDir, "intel-history.json"), JSON.stringify(history));
  const stories = (await read("news/stories.json"))?.stories ?? [];
  const context = aiContext({ snap, alerts: alerts?.alerts ?? [], earnings, stories, now });
  await writeFile(path.join(dataDir, "ai-context.json"), JSON.stringify(context));
  log(`intel: pulse ${snap.pulse.score} (${snap.pulse.label}), ${Object.keys(history.days[day].ratings).length} ratings logged for ${day}; history since ${history.since}, ${Object.keys(history.days).length} session(s)`);
  return history;
}

if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const dataDir = path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), "public", "data"));
  await logIntel({ dataDir }).catch((error) => console.error(`intel: ${error instanceof Error ? error.message : error}`));
}
