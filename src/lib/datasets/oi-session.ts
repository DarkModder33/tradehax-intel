import { sessionDate } from "./options-day.ts";
import type { OiPoint } from "./oi.ts";

type Contracts = Record<string, number>;
interface Sample {
  day: string;
  source: string;
  contracts: Contracts;
}
interface SymbolHistory {
  latest: Sample;
  baseline?: Sample;
}
export interface OiState {
  version: 2;
  symbols: Record<string, SymbolHistory>;
}
export interface OiObservation {
  symbol: string;
  source: string;
  contracts: Contracts;
}

/** A missing vendor field is not zero open interest. Accept explicit nonnegative integers only. */
export function observedOi(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value.trim()))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function observedContracts(options: unknown[]): Contracts {
  const contracts: Contracts = Object.create(null);
  for (const row of options) {
    if (!row || typeof row !== "object") continue;
    const raw = row as Record<string, unknown>;
    const occ = typeof raw.option === "string" ? raw.option.trim().toUpperCase() : "";
    const oi = observedOi(raw.open_interest);
    if (/^[A-Z0-9. _-]+\d{6}[CP]\d{8}$/.test(occ) && oi != null) contracts[occ] = oi;
  }
  return contracts;
}

// Scheduled full-day NYSE US-equity holidays, 2026–28. Early closes remain sessions.
// Source: https://www.nyse.com/trade/hours-calendars (calendar checked Dec 23, 2026).
// Refuse to advance a baseline beyond the published range until the calendar is extended.
// The data runner retains the last good dataset and marks it stale on this error.
const CLOSED = new Set([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
  "2028-01-17", "2028-02-21", "2028-04-14", "2028-05-29", "2028-06-19", "2028-07-04", "2028-09-04", "2028-11-23", "2028-12-25",
]);

/** Keep non-trading-day observations on the last open ET date. */
export function oiCollectionDay(now: Date): string {
  for (let days = 0; days <= 7; days += 1) {
    const day = sessionDate(new Date(now.getTime() - days * 86_400_000));
    if (day && (day < "2026-01-01" || day > "2028-12-31")) throw new Error("OI exchange calendar unavailable for " + day + "; update NYSE trading holidays.");
    if (day && !CLOSED.has(day)) return day;
  }
  throw new Error("Could not determine OI collection date.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function validSample(value: unknown): value is Sample {
  if (!isRecord(value)) return false;
  return typeof value.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.day) &&
    Number.isFinite(Date.parse(value.day)) && new Date(value.day).toISOString().slice(0, 10) === value.day &&
    typeof value.source === "string" && value.source.length > 0 && isRecord(value.contracts);
}
function validHistory(value: unknown): SymbolHistory | null {
  if (!isRecord(value) || !validSample(value.latest)) return null;
  const latest = value.latest;
  const baseline = validSample(value.baseline) && value.baseline.day < latest.day &&
    value.baseline.source === latest.source ? value.baseline : undefined;
  return { latest, ...(baseline ? { baseline } : {}) };
}

/** Compare the latest observation to a frozen earlier-session sample from the same source.
 * Intraday polls must never replace the comparison baseline. Missing symbols leave their
 * history intact. A source change or legacy undated snapshot starts a new baseline. */
export function updateOiState(prior: unknown, observations: OiObservation[], day: string) {
  const symbols: OiState["symbols"] = Object.create(null);
  if (isRecord(prior) && prior.version === 2 && isRecord(prior.symbols)) {
    for (const [key, value] of Object.entries(prior.symbols)) {
      const history = validHistory(value);
      if (history) symbols[key] = history;
    }
  }
  const rows: (OiPoint & { baselineDay: string; source: string })[] = [];
  let compared = 0;
  let comparedSymbols = 0;
  let fetched = 0;
  const sources = new Set<string>();
  for (const observation of observations) {
    const { symbol, source, contracts } = observation;
    if (!Object.keys(contracts).length) continue;
    const history = symbols[symbol];
    // Ignore a delayed/out-of-order poll rather than rolling the stored state back.
    if (history && day < history.latest.day) continue;
    fetched += 1;
    sources.add(source);
    const sameSource = history?.latest.source === source;
    const baseline = sameSource
      ? history.latest.day < day ? history.latest : history.baseline
      : undefined;
    const latest = { day, source, contracts };
    symbols[symbol] = { latest, ...(baseline ? { baseline } : {}) };
    if (!baseline || baseline.day >= day || baseline.source !== source) continue;

    let overlap = 0;
    for (const [occ, current] of Object.entries(contracts)) {
      if (!Object.hasOwn(baseline.contracts, occ)) continue;
      const previous = observedOi(baseline.contracts[occ]);
      if (previous == null) continue;
      overlap += 1;
      if (current !== previous) rows.push({ symbol: occ, previous, current, change: current - previous, baselineDay: baseline.day, source });
    }
    compared += overlap;
    if (overlap) comparedSymbols += 1;
  }
  rows.sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.symbol.localeCompare(b.symbol));
  const state: OiState = { version: 2, symbols };
  return { state, rows: rows.slice(0, 500), changed: rows.length, compared, comparedSymbols, fetched, sources: [...sources] };
}
