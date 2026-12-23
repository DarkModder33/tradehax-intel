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

/** Keep Saturday's after-hours collection on Friday's ET date. */
export function oiCollectionDay(now: Date): string {
  for (let days = 0; days <= 2; days += 1) {
    const day = sessionDate(new Date(now.getTime() - days * 86_400_000));
    if (day) return day;
  }
  throw new Error("Could not determine OI collection date.");
}

/** Compare the latest observation to a frozen earlier-session sample from the same source.
 * Intraday polls must never replace the comparison baseline. Missing symbols leave their
 * history intact. A source change or legacy undated snapshot starts a new baseline. */
export function updateOiState(prior: unknown, observations: OiObservation[], day: string) {
  const old = prior as Partial<OiState> | null;
  const symbols: OiState["symbols"] = old?.version === 2 && old.symbols ? { ...old.symbols } : {};
  const rows: (OiPoint & { baselineDay: string; source: string })[] = [];
  let compared = 0;
  let comparedSymbols = 0;
  let fetched = 0;
  const sources = new Set<string>();
  for (const observation of observations) {
    const { symbol, source, contracts } = observation;
    if (!Object.keys(contracts).length) continue;
    fetched += 1;
    sources.add(source);
    const history = symbols[symbol];
    // Ignore a delayed/out-of-order poll rather than rolling the stored state back.
    if (history && day < history.latest.day) continue;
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
