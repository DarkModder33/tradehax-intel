/**
 * Build-time access to the published datasets (the `data` branch). Server components only.
 * Pages CI checks the data branch out to `data-branch/data`; local builds can point
 * TRADEHAX_DATA_DIR anywhere. Seed files in public/data are the last fallback.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const cache = new Map<string, unknown>();

export function dataDirs(): string[] {
  const cwd = process.cwd();
  return [process.env.TRADEHAX_DATA_DIR, path.join(cwd, "data-branch", "data"), path.join(cwd, "data"), path.join(cwd, "public", "data")].filter(
    (dir): dir is string => Boolean(dir) && existsSync(dir as string),
  );
}

export function readData<T>(name: string): T | null {
  if (cache.has(name)) return cache.get(name) as T | null;
  let value: T | null = null;
  for (const dir of dataDirs()) {
    const file = path.join(dir, name);
    if (!existsSync(file)) continue;
    try {
      value = JSON.parse(readFileSync(file, "utf8")) as T;
      break;
    } catch {
      // A truncated file falls through to the next directory.
    }
  }
  cache.set(name, value);
  return value;
}

export interface Meta {
  asOf?: string | null;
  source?: string;
  delay?: string;
  stale?: boolean;
  unavailable?: boolean;
}

export interface TechnicalRow {
  rsi14?: number | null;
  sma50?: number | null;
  sma200?: number | null;
  pctFrom52wHigh?: number | null;
  atrPct?: number | null;
  rvol20?: number | null;
  ret5d?: number | null;
  ret1m?: number | null;
  ret3m?: number | null;
}

export interface OptionsDay {
  date: string;
  spot?: number | null;
  callVolume?: number | null;
  putVolume?: number | null;
  callPremium?: number | null;
  putPremium?: number | null;
  netGex?: number | null;
  flip?: number | null;
  regime?: string | null;
  asOf?: string;
}

export interface UniverseRow {
  symbol: string;
  name?: string;
  sector?: string;
  industry?: string;
  mcap?: number | null;
  price?: number | null;
  change?: number | null;
  volume?: number | null;
}

export interface Bundle {
  technicals: { meta?: Meta; rows: Record<string, TechnicalRow> } | null;
  options: { asOf?: string; stale?: boolean; series: Record<string, OptionsDay[]> } | null;
  universe: { meta?: Meta; rows: UniverseRow[] } | null;
  iv: { meta?: Meta; rows: { symbol: string; iv30: number | null; close?: number | null; asOf?: string }[] } | null;
  ivHistory: { stale?: boolean; series: Record<string, [string, number, number][]> } | null;
  insiders: { meta?: Meta; rows: { filed?: string; trade?: { owner?: string; ticker?: string; code?: string; shares?: number; price?: number; acquired?: boolean } }[] } | null;
  congress: { meta?: Meta; rows: { ticker?: string; member?: string; party?: string; type?: string; amount?: string; transactionDate?: string; filed?: string; url?: string }[] } | null;
  earnings: { meta?: Meta; rows: { sym: string; reportDate: string; realized?: number | null; implied?: number | null; surprisePct?: number | null }[]; upcoming?: { sym: string; reportDate: string; implied?: number | null; avgMove?: number | null; samples?: number }[] } | null;
  shorts: { meta?: Meta; rows: { symbolCode?: string; currentShortPositionQuantity?: number; daysToCoverQuantity?: number; changePercent?: number; settlementDate?: string }[] } | null;
  ats: { meta?: Meta; rows: { symbol?: string; totalWeeklyShareQuantity?: number; totalNotionalSum?: number; weekStartDate?: string; marketParticipantName?: string }[] } | null;
  alerts: { meta?: Meta; alerts: import("@/lib/alerts/feed").Alert[] } | null;
  manifest: { generatedAt?: string | null; datasets?: Record<string, Meta & { rows?: number; stale?: boolean; unavailable?: boolean }> } | null;
}

export function loadBundle(): Bundle {
  return {
    technicals: readData("technicals.json"),
    options: readData("options-history.json"),
    universe: readData("universe.json"),
    iv: readData("iv.json"),
    ivHistory: readData("iv-history.json"),
    insiders: readData("insiders.json"),
    congress: readData("congress.json"),
    earnings: readData("earnings-moves.json"),
    shorts: readData("shorts.json"),
    ats: readData("ats.json"),
    alerts: readData("alerts.json"),
    manifest: readData("manifest.json"),
  };
}
