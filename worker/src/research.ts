import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseOcc } from "../../src/lib/sources/occ.ts";

export type ResearchLabel = "down" | "no_trade" | "up";

export interface ResearchQuote {
  contract: string;
  root: string;
  time: string;
  receivedAt: string;
  contextAsOf: string | null;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  bidExchange: string;
  askExchange: string;
  conditions: string[];
  delta: number | null;
  gamma: number | null;
  vega: number | null;
  theta: number | null;
  rho: number | null;
  iv: number | null;
  underlyingPrice: number | null;
}

export interface ResearchTrade {
  contract: string;
  root: string;
  time: string;
  receivedAt: string;
  tradeId: string;
  price: number;
  size: number;
  exchange: string;
  conditions: string[];
}

export interface LabeledObservation {
  quote: ResearchQuote;
  label: ResearchLabel;
  horizonSeconds: number;
  exitTime: string;
  longNet: number;
  shortNet: number;
  features: number[];
}

function finite(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidQuote(quote: ResearchQuote): boolean {
  return Boolean(
    quote.contract &&
      quote.root &&
      Number.isFinite(Date.parse(quote.time)) &&
      Number.isFinite(Date.parse(quote.receivedAt)) &&
      (quote.contextAsOf === null || Number.isFinite(Date.parse(quote.contextAsOf))) &&
      Number.isFinite(quote.bid) &&
      Number.isFinite(quote.ask) &&
      quote.bid >= 0 &&
      quote.ask > 0 &&
      quote.ask >= quote.bid &&
      quote.bidSize >= 0 &&
      quote.askSize >= 0 &&
      typeof quote.bidExchange === "string" &&
      typeof quote.askExchange === "string" &&
      Array.isArray(quote.conditions) &&
      [quote.delta, quote.gamma, quote.vega, quote.theta, quote.rho, quote.iv].every((value) => value === null || Number.isFinite(value)) &&
      (quote.underlyingPrice === null || (Number.isFinite(quote.underlyingPrice) && quote.underlyingPrice > 0)),
  );
}

export class ResearchStore {
  private db: DatabaseSync | null = null;
  private readonly filename: string;

  constructor(filename = process.env.OPTIONS_RESEARCH_DB ?? "data/options-research.sqlite") {
    this.filename = filename;
  }

  private database(): DatabaseSync {
    if (this.db) return this.db;
    if (this.filename !== ":memory:") mkdirSync(path.dirname(path.resolve(this.filename)), { recursive: true });
    const db = new DatabaseSync(this.filename);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS option_quotes (
        contract TEXT NOT NULL,
        root TEXT NOT NULL,
        time TEXT NOT NULL,
        received_at TEXT NOT NULL,
        context_as_of TEXT,
        bid REAL NOT NULL,
        ask REAL NOT NULL,
        bid_size INTEGER NOT NULL,
        ask_size INTEGER NOT NULL,
        bid_exchange TEXT NOT NULL,
        ask_exchange TEXT NOT NULL,
        conditions TEXT NOT NULL,
        delta REAL,
        gamma REAL,
        vega REAL,
        theta REAL,
        rho REAL,
        iv REAL,
        underlying_price REAL,
        PRIMARY KEY (contract, time, bid, ask, bid_size, ask_size, bid_exchange, ask_exchange, conditions)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS option_quotes_root_time ON option_quotes(root, time);
      CREATE INDEX IF NOT EXISTS option_quotes_contract_time ON option_quotes(contract, time);
      CREATE TABLE IF NOT EXISTS option_trades (
        contract TEXT NOT NULL,
        time TEXT NOT NULL,
        trade_id TEXT NOT NULL,
        root TEXT NOT NULL,
        received_at TEXT NOT NULL,
        price REAL NOT NULL,
        size INTEGER NOT NULL,
        exchange TEXT NOT NULL,
        conditions TEXT NOT NULL,
        PRIMARY KEY (contract, time, trade_id)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS option_trades_root_time ON option_trades(root, time);
    `);
    this.db = db;
    return db;
  }

  recordQuotes(quotes: ResearchQuote[]): number {
    const db = this.database();
    const insert = db.prepare(`
      INSERT OR IGNORE INTO option_quotes
        (contract, root, time, received_at, context_as_of, bid, ask, bid_size, ask_size, bid_exchange, ask_exchange, conditions,
         delta, gamma, vega, theta, rho, iv, underlying_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let inserted = 0;
    db.exec("BEGIN");
    try {
      for (const quote of quotes) {
        if (!isValidQuote(quote)) continue;
        const result = insert.run(
          quote.contract,
          quote.root,
          new Date(quote.time).toISOString(),
          new Date(quote.receivedAt).toISOString(),
          quote.contextAsOf ? new Date(quote.contextAsOf).toISOString() : null,
          quote.bid,
          quote.ask,
          quote.bidSize,
          quote.askSize,
          quote.bidExchange,
          quote.askExchange,
          JSON.stringify(quote.conditions),
          quote.delta,
          quote.gamma,
          quote.vega,
          quote.theta,
          quote.rho,
          quote.iv,
          quote.underlyingPrice,
        );
        inserted += Number(result.changes);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return inserted;
  }

  recordTrades(trades: ResearchTrade[]): number {
    const db = this.database();
    const insert = db.prepare(`
      INSERT OR IGNORE INTO option_trades
        (contract, time, trade_id, root, received_at, price, size, exchange, conditions)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let inserted = 0;
    db.exec("BEGIN");
    try {
      for (const trade of trades) {
        if (
          !trade.contract ||
          !trade.root ||
          !Number.isFinite(Date.parse(trade.time)) ||
          !Number.isFinite(Date.parse(trade.receivedAt)) ||
          !Number.isFinite(trade.price) ||
          trade.price <= 0 ||
          !Number.isInteger(trade.size) ||
          trade.size <= 0 ||
          !Array.isArray(trade.conditions)
        ) continue;
        const result = insert.run(
          trade.contract,
          new Date(trade.time).toISOString(),
          trade.tradeId,
          trade.root,
          new Date(trade.receivedAt).toISOString(),
          trade.price,
          trade.size,
          trade.exchange,
          JSON.stringify(trade.conditions),
        );
        inserted += Number(result.changes);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return inserted;
  }

  quotes(options: { root?: string; start?: string; end?: string; limit?: number } = {}): ResearchQuote[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (options.root) {
      clauses.push("root = ?");
      params.push(options.root.toUpperCase());
    }
    if (options.start) {
      clauses.push("time >= ?");
      params.push(new Date(options.start).toISOString());
    }
    if (options.end) {
      clauses.push("time <= ?");
      params.push(new Date(options.end).toISOString());
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(Math.max(Math.floor(options.limit ?? 30_000), 1), 100_000);
    const rows = this.database()
      .prepare(`SELECT contract, root, time, receivedAt, contextAsOf, bid, ask, bidSize, askSize, bidExchange, askExchange, conditions,
          delta, gamma, vega, theta, rho, iv, underlyingPrice
        FROM (
          SELECT contract, root, time, received_at AS receivedAt, context_as_of AS contextAsOf, bid, ask, bid_size AS bidSize, ask_size AS askSize,
            bid_exchange AS bidExchange, ask_exchange AS askExchange, conditions, delta, gamma, vega, theta, rho, iv,
            underlying_price AS underlyingPrice
          FROM option_quotes ${where} ORDER BY time DESC LIMIT ?
        ) ORDER BY time ASC`)
      .all(...params, limit) as unknown as (Omit<ResearchQuote, "conditions"> & { conditions: string })[];
    return rows.map(({ conditions, ...row }) => ({ ...row, conditions: JSON.parse(conditions) as string[] }));
  }

  trades(options: { root?: string; start?: string; end?: string; limit?: number } = {}): ResearchTrade[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (options.root) {
      clauses.push("root = ?");
      params.push(options.root.toUpperCase());
    }
    if (options.start) {
      clauses.push("time >= ?");
      params.push(new Date(options.start).toISOString());
    }
    if (options.end) {
      clauses.push("time <= ?");
      params.push(new Date(options.end).toISOString());
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(Math.max(Math.floor(options.limit ?? 30_000), 1), 100_000);
    const rows = this.database()
      .prepare(`SELECT contract, root, time, receivedAt, tradeId, price, size, exchange, conditions
        FROM (
          SELECT contract, root, time, received_at AS receivedAt, trade_id AS tradeId, price, size, exchange, conditions
          FROM option_trades ${where} ORDER BY time DESC LIMIT ?
        ) ORDER BY time ASC`)
      .all(...params, limit) as unknown as (Omit<ResearchTrade, "conditions"> & { conditions: string })[];
    return rows.map(({ conditions, ...row }) => ({ ...row, conditions: JSON.parse(conditions) as string[] }));
  }

  counts(): { quotes: number; trades: number; firstQuote: string | null; lastQuote: string | null } {
    const row = this.database().prepare(`
      SELECT
        (SELECT COUNT(*) FROM option_quotes) AS quotes,
        (SELECT COUNT(*) FROM option_trades) AS trades,
        (SELECT MIN(time) FROM option_quotes) AS firstQuote,
        (SELECT MAX(time) FROM option_quotes) AS lastQuote
    `).get() as { quotes: number; trades: number; firstQuote: string | null; lastQuote: string | null };
    return row;
  }
}

export const researchStore = new ResearchStore();

export function toResearchQuote(
  contract: string,
  raw: Record<string, unknown>,
  receivedAt: string,
  context?: { asOf?: string; delta?: number; gamma?: number; vega?: number; theta?: number; rho?: number; iv?: number; underlyingPrice?: number },
): ResearchQuote | null {
  const occ = parseOcc(contract);
  const bid = finite(raw.bp);
  const ask = finite(raw.ap);
  const time = typeof raw.t === "string" ? raw.t : "";
  if (!occ || bid == null || ask == null || !time) return null;
  const conditions = Array.isArray(raw.c)
    ? raw.c.filter((value): value is string => typeof value === "string")
    : typeof raw.c === "string" ? [raw.c] : [];
  return {
    contract,
    root: occ.root,
    time,
    receivedAt,
    contextAsOf: context?.asOf && Number.isFinite(Date.parse(context.asOf)) ? context.asOf : null,
    bid,
    ask,
    bidSize: Math.max(0, Math.floor(finite(raw.bs) ?? 0)),
    askSize: Math.max(0, Math.floor(finite(raw.as) ?? 0)),
    bidExchange: typeof raw.bx === "string" ? raw.bx : "",
    askExchange: typeof raw.ax === "string" ? raw.ax : "",
    conditions,
    delta: finite(context?.delta),
    gamma: finite(context?.gamma),
    vega: finite(context?.vega),
    theta: finite(context?.theta),
    rho: finite(context?.rho),
    iv: finite(context?.iv),
    underlyingPrice: finite(context?.underlyingPrice),
  };
}

export function toResearchTrade(contract: string, raw: Record<string, unknown>, receivedAt: string): ResearchTrade | null {
  const occ = parseOcc(contract);
  const price = finite(raw.p);
  const size = finite(raw.s);
  const time = typeof raw.t === "string" ? raw.t : "";
  if (!occ || price == null || size == null || !time) return null;
  const conditions = Array.isArray(raw.c) ? raw.c.filter((value): value is string => typeof value === "string") : [];
  const identity = typeof raw.i === "string" || typeof raw.i === "number"
    ? String(raw.i)
    : `${time}|${String(raw.x ?? "")}|${price}|${size}|${conditions.join(",")}`;
  return {
    contract,
    root: occ.root,
    time,
    receivedAt,
    tradeId: identity,
    price,
    size: Math.floor(size),
    exchange: typeof raw.x === "string" ? raw.x : "",
    conditions,
  };
}

function quoteMid(quote: ResearchQuote): number {
  return (quote.bid + quote.ask) / 2;
}

function priorReturn(quotes: ResearchQuote[], index: number, seconds: number): number {
  const current = quotes[index];
  const target = Date.parse(current.time) - seconds * 1000;
  const tolerance = seconds * 0.5 * 1000;
  let low = 0;
  let high = index;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (Date.parse(quotes[middle].time) <= target) low = middle;
    else high = middle - 1;
  }
  const prior = quotes[low];
  if (!prior || target - Date.parse(prior.time) < 0 || target - Date.parse(prior.time) > tolerance) return 0;
  const base = quoteMid(prior);
  return base > 0 ? (quoteMid(current) - base) / base : 0;
}

function featuresAt(quotes: ResearchQuote[], index: number): number[] {
  const quote = quotes[index];
  const mid = quoteMid(quote);
  const spreadPct = mid > 0 ? (quote.ask - quote.bid) / mid : 1;
  const option = parseOcc(quote.contract);
  const moneyness = option && quote.underlyingPrice && quote.underlyingPrice > 0
    ? (quote.underlyingPrice - option.strike) / quote.underlyingPrice
    : 0;
  return [
    priorReturn(quotes, index, 60),
    priorReturn(quotes, index, 300),
    Math.min(spreadPct, 2),
    quote.delta ?? 0,
    quote.gamma ?? 0,
    quote.vega ?? 0,
    quote.theta ?? 0,
    quote.rho ?? 0,
    quote.iv ?? 0,
    moneyness,
  ];
}

export function labelQuotes(
  input: ResearchQuote[],
  horizonSeconds: number,
  commissionPerContract = 0.65,
): LabeledObservation[] {
  if (!Number.isInteger(horizonSeconds) || horizonSeconds < 1 || !Number.isFinite(commissionPerContract) || commissionPerContract < 0) {
    throw new Error("invalid horizon or commission");
  }
  const quotes = input
    .filter(isValidQuote)
    .slice()
    .sort((a, b) => a.contract.localeCompare(b.contract) || Date.parse(a.time) - Date.parse(b.time));
  const byContract = new Map<string, ResearchQuote[]>();
  for (const quote of quotes) {
    const list = byContract.get(quote.contract) ?? [];
    list.push(quote);
    byContract.set(quote.contract, list);
  }
  const output: LabeledObservation[] = [];
  const maxOffset = Math.max(15, horizonSeconds * 0.25) * 1000;
  for (const observations of byContract.values()) {
    for (let index = 0; index < observations.length; index++) {
      const entry = observations[index];
      const target = Date.parse(entry.time) + horizonSeconds * 1000;
      let low = index + 1;
      let high = observations.length;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (Date.parse(observations[middle].time) < target) low = middle + 1;
        else high = middle;
      }
      const candidate = observations[low];
      const exit = candidate && Date.parse(candidate.time) - target <= maxOffset ? candidate : undefined;
      if (
        !exit ||
        entry.ask < entry.bid ||
        exit.ask < exit.bid ||
        entry.bidSize < 1 ||
        entry.askSize < 1 ||
        exit.bidSize < 1 ||
        exit.askSize < 1
      ) continue;
      const fee = commissionPerContract * 2;
      const longNet = exit.bid - entry.ask - fee;
      const shortNet = entry.bid - exit.ask - fee;
      const label: ResearchLabel = longNet > 0 ? "up" : shortNet > 0 ? "down" : "no_trade";
      output.push({
        quote: entry,
        label,
        horizonSeconds,
        exitTime: exit.time,
        longNet,
        shortNet,
        features: featuresAt(observations, index),
      });
    }
  }
  return output.sort((a, b) => Date.parse(a.quote.time) - Date.parse(b.quote.time));
}

const LABELS: ResearchLabel[] = ["down", "no_trade", "up"];

function fitSoftmax(samples: LabeledObservation[]): { mean: number[]; scale: number[]; weights: number[][] } {
  const featureCount = samples[0].features.length;
  const mean = Array.from({ length: featureCount }, (_, column) =>
    samples.reduce((sum, row) => sum + row.features[column], 0) / samples.length,
  );
  const scale = Array.from({ length: featureCount }, (_, column) => {
    const variance = samples.reduce((sum, row) => sum + (row.features[column] - mean[column]) ** 2, 0) / samples.length;
    return Math.sqrt(variance) || 1;
  });
  const weights = Array.from({ length: LABELS.length }, () => Array(featureCount + 1).fill(0) as number[]);
  for (let epoch = 0; epoch < 180; epoch++) {
    const gradients = weights.map(() => Array(featureCount + 1).fill(0) as number[]);
    for (const sample of samples) {
      const x = [1, ...sample.features.map((value, i) => (value - mean[i]) / scale[i])];
      const logits = weights.map((row) => row.reduce((sum, weight, i) => sum + weight * x[i], 0));
      const max = Math.max(...logits);
      const exps = logits.map((value) => Math.exp(value - max));
      const total = exps.reduce((a, b) => a + b, 0);
      const actual = LABELS.indexOf(sample.label);
      for (let label = 0; label < LABELS.length; label++) {
        const error = exps[label] / total - (label === actual ? 1 : 0);
        for (let i = 0; i < x.length; i++) gradients[label][i] += error * x[i];
      }
    }
    for (let label = 0; label < LABELS.length; label++) {
      for (let i = 0; i < weights[label].length; i++) {
        const penalty = i === 0 ? 0 : 0.01 * weights[label][i];
        weights[label][i] -= 0.08 * (gradients[label][i] / samples.length + penalty);
      }
    }
  }
  return { mean, scale, weights };
}

function predict(sample: LabeledObservation, model: ReturnType<typeof fitSoftmax>): number[] {
  const x = [1, ...sample.features.map((value, i) => (value - model.mean[i]) / model.scale[i])];
  const logits = model.weights.map((row) => row.reduce((sum, weight, i) => sum + weight * x[i], 0));
  const max = Math.max(...logits);
  const exp = logits.map((value) => Math.exp(value - max));
  const total = exp.reduce((a, b) => a + b, 0);
  return exp.map((value) => value / total);
}

export function walkForwardReport(
  samples: LabeledObservation[],
  folds = 3,
): {
  status: "insufficient_data" | "evaluated";
  sampleCount: number;
  minimumTrainingSamples: number;
  folds: { trainCount: number; purgedTrainCount: number; testCount: number; accuracy: number; majorityBaselineAccuracy: number; macroF1: number; logLoss: number; brierScore: number }[];
} {
  const ordered = samples.slice().sort((a, b) => Date.parse(a.quote.time) - Date.parse(b.quote.time));
  const requestedFolds = Math.floor(folds);
  const foldCount = Math.min(Math.max(Number.isFinite(requestedFolds) ? requestedFolds : 3, 2), 5);
  const timestamps = [...new Set(ordered.map((sample) => Date.parse(sample.quote.time)))];
  const initialTrainPeriods = Math.floor(timestamps.length / (foldCount + 1));
  const testPeriods = Math.floor((timestamps.length - initialTrainPeriods) / foldCount);
  if (initialTrainPeriods < 1 || testPeriods < 1) {
    return { status: "insufficient_data", sampleCount: ordered.length, minimumTrainingSamples: 100, folds: [] };
  }
  const boundaries = Array.from({ length: foldCount }, (_, fold) => initialTrainPeriods + fold * testPeriods);
  const initialBoundary = timestamps[boundaries[0]];
  const initialTraining = ordered.filter((sample) => Date.parse(sample.quote.time) < initialBoundary && Date.parse(sample.exitTime) < initialBoundary);
  if (initialTraining.length < 100) {
    return { status: "insufficient_data", sampleCount: ordered.length, minimumTrainingSamples: 100, folds: [] };
  }
  const results: ReturnType<typeof walkForwardReport>["folds"] = [];
  for (let fold = 0; fold < foldCount; fold++) {
    const trainCutoff = timestamps[boundaries[fold]];
    const testCutoff = fold === foldCount - 1 ? Infinity : timestamps[Math.min(boundaries[fold] + testPeriods, timestamps.length)];
    const allTraining = ordered.filter((sample) => Date.parse(sample.quote.time) < trainCutoff);
    const training = allTraining.filter((sample) => Date.parse(sample.exitTime) < trainCutoff);
    const testing = ordered.filter((sample) => {
      const time = Date.parse(sample.quote.time);
      return time >= trainCutoff && time < testCutoff;
    });
    if (training.length < 100 || testing.length < 25) {
      return { status: "insufficient_data", sampleCount: ordered.length, minimumTrainingSamples: 100, folds: [] };
    }
    const model = fitSoftmax(training);
    const trainingCounts = LABELS.map((label) => training.filter((sample) => sample.label === label).length);
    const majorityLabel = trainingCounts.indexOf(Math.max(...trainingCounts));
    const confusion = Array.from({ length: LABELS.length }, () => Array(LABELS.length).fill(0) as number[]);
    let logLoss = 0;
    let brier = 0;
    for (const sample of testing) {
      const probabilities = predict(sample, model);
      const actual = LABELS.indexOf(sample.label);
      const predicted = probabilities.indexOf(Math.max(...probabilities));
      confusion[actual][predicted] += 1;
      logLoss -= Math.log(Math.max(probabilities[actual], 1e-12));
      for (let index = 0; index < LABELS.length; index++) {
        brier += (probabilities[index] - (index === actual ? 1 : 0)) ** 2;
      }
    }
    const f1 = LABELS.map((_, label) => {
      const tp = confusion[label][label];
      const fp = confusion.reduce((sum, row, actual) => sum + (actual === label ? 0 : row[label]), 0);
      const fn = confusion[label].reduce((sum, count, predicted) => sum + (predicted === label ? 0 : count), 0);
      return 2 * tp / Math.max(1, 2 * tp + fp + fn);
    });
    results.push({
      trainCount: training.length,
      purgedTrainCount: allTraining.length - training.length,
      testCount: testing.length,
      accuracy: confusion.reduce((sum, row, label) => sum + row[label], 0) / testing.length,
      majorityBaselineAccuracy: testing.filter((sample) => LABELS[majorityLabel] === sample.label).length / testing.length,
      macroF1: f1.reduce((sum, score) => sum + score, 0) / LABELS.length,
      logLoss: logLoss / testing.length,
      brierScore: brier / (testing.length * LABELS.length),
    });
  }
  return { status: "evaluated", sampleCount: ordered.length, minimumTrainingSamples: 100, folds: results };
}
