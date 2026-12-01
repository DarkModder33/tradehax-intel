// Deletes specific posts that were already sent, by ledger key, and records the retraction in the
// ledger. Keys stay in `posted`, so the posters never send them again.
// Env: RETRACT_KEYS (comma-separated ledger keys), RETRACT_REASON, SOCIAL_LEDGER, SOCIAL_DRYRUN,
// TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, DISCORD_WEBHOOK_URL. Prints ids and outcomes only, never secrets.
import { readFileSync, writeFileSync } from "node:fs";

export function discordMessageUrl(raw, id) {
  const url = new URL(raw);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/messages/${id}`;
  url.searchParams.delete("wait");
  return url.toString();
}

async function deleteTelegram(env, id) {
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/deleteMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, message_id: Number(id) }),
  });
  const body = await response.json().catch(() => ({}));
  if (body.ok) return "deleted";
  if (/message to delete not found/i.test(body.description ?? "")) return "already gone";
  return `failed: ${response.status} ${body.description ?? ""}`.trim();
}

async function deleteDiscord(env, id) {
  const response = await fetch(discordMessageUrl(env.DISCORD_WEBHOOK_URL, id), { method: "DELETE" });
  if (response.status === 204) return "deleted";
  if (response.status === 404) return "already gone";
  const text = await response.text().catch(() => "");
  return `failed: ${response.status} ${text.slice(0, 120)}`;
}

async function main(env = process.env) {
  const ledgerPath = env.SOCIAL_LEDGER;
  const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
  const keys = String(env.RETRACT_KEYS ?? "").split(",").map((key) => key.trim()).filter(Boolean);
  const dry = env.SOCIAL_DRYRUN === "1";
  const unknown = keys.filter((key) => !ledger.messages?.[key]);
  if (unknown.length) throw new Error(`Not in the ledger, nothing done: ${unknown.join(", ")}`);
  ledger.retracted ??= {};
  const totals = { telegram: 0, discord: 0, failures: [] };
  for (const key of keys) {
    const ids = ledger.messages[key];
    const result = { at: new Date().toISOString(), reason: env.RETRACT_REASON ?? "retracted" };
    for (const [network, run] of [["telegram", deleteTelegram], ["discord", deleteDiscord]]) {
      const id = ids[network];
      if (!id) continue;
      const configured = network === "telegram" ? env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID : env.DISCORD_WEBHOOK_URL;
      const outcome = dry ? "dry run" : configured ? await run(env, id) : "failed: not configured";
      result[network] = { id, outcome };
      if (outcome === "deleted" || outcome === "already gone") totals[network]++;
      else if (!dry) totals.failures.push(`${network} ${id} (${key}): ${outcome}`);
      console.log(`${key} ${network} ${id}: ${outcome}`);
    }
    if (!dry) ledger.retracted[key] = result;
  }
  if (!dry) writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
  console.log(`summary: telegram ${totals.telegram}/${keys.length}, discord ${totals.discord}/${keys.length}, failures ${totals.failures.length}`);
  for (const failure of totals.failures) console.log(`FAILED ${failure}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
