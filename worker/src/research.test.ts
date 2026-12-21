import { describe, expect, it } from "vitest";
import {
  labelQuotes,
  ResearchStore,
  toResearchQuote,
  toResearchTrade,
  walkForwardReport,
  type LabeledObservation,
  type ResearchQuote,
} from "./research.ts";

const contract = "SPY260320C00500000";
const root = "SPY";

function quote(seconds: number, bid: number, ask: number): ResearchQuote {
  const time = new Date(Date.UTC(2026, 0, 2, 15, 0, seconds)).toISOString();
  return {
    contract,
    root,
    time,
    receivedAt: time,
    contextAsOf: time,
    bid,
    ask,
    bidSize: 10,
    askSize: 12,
    bidExchange: "C",
    askExchange: "C",
    conditions: [],
    delta: 0.5,
    gamma: 0.02,
    vega: 0.1,
    theta: -0.02,
    rho: 0.01,
    iv: 0.3,
    underlyingPrice: 500,
  };
}

describe("options research pipeline", () => {
  it("normalizes timestamped Alpaca quote and trade events", () => {
    const now = "2026-01-02T15:00:00.000Z";
    expect(toResearchQuote(contract, { t: now, bp: 1, ap: 1.1, bs: 4, as: 5 }, now)?.root).toBe(root);
    expect(toResearchQuote("not-an-occ", { t: now, bp: 1, ap: 1.1 }, now)).toBeNull();
    expect(toResearchTrade(contract, { t: now, p: 1.05, s: 3, x: "C", c: ["I"], i: 17 }, now)).toMatchObject({
      root,
      tradeId: "17",
      conditions: ["I"],
    });
  });

  it("deduplicates stored events and replays bounded quote history", () => {
    const store = new ResearchStore(":memory:");
    const first = quote(0, 1, 1.1);
    const second = quote(60, 1.3, 1.4);
    expect(store.recordQuotes([first, first, second])).toBe(2);
    expect(store.recordQuotes([first])).toBe(0);
    const timeAndPrice = toResearchTrade(contract, { t: first.time, p: 1.05, s: 3, x: "C", c: ["I"], i: 17 }, first.receivedAt)!;
    expect(store.recordTrades([timeAndPrice, timeAndPrice])).toBe(1);
    expect(store.trades({ root, limit: 1 })).toMatchObject([{ price: 1.05, conditions: ["I"] }]);
    expect(store.quotes({ root, limit: 1 })).toEqual([second]);
    expect(store.counts()).toMatchObject({ quotes: 2, trades: 1 });
  });

  it("labels outcomes using executable quote sides, a fee estimate, and a horizon tolerance", () => {
    const rows = [
      quote(0, 1, 1.1),
      quote(60, 1.3, 1.4),
      quote(120, 0.7, 0.8),
      quote(600, 0.7, 0.8),
    ];
    const labels = labelQuotes(rows, 60, 0);
    expect(labels.map((sample) => sample.label)).toEqual(["up", "down"]);
    expect(labels[0].longNet).toBeCloseTo(0.2);
    expect(labels[1].shortNet).toBeCloseTo(0.5);
    expect(labelQuotes(rows, 60, 0.3).every((sample) => sample.label === "no_trade")).toBe(true);
    expect(labelQuotes([{ ...rows[0], askSize: 0 }, rows[1]], 60, 0)).toHaveLength(0);
  });

  it("reports expanding-window out-of-sample metrics and withholds undersized samples", () => {
    const samples: LabeledObservation[] = Array.from({ length: 900 }, (_, index) => {
      const label = index % 2 === 0 ? "up" : "down";
      const time = new Date(Date.UTC(2026, 0, 2, 15, 0, index)).toISOString();
      return {
        quote: { ...quote(index, 1, 1.1), time },
        label,
        horizonSeconds: 60,
        exitTime: new Date(Date.parse(time) + 60_000).toISOString(),
        longNet: 0,
        shortNet: 0,
        features: [label === "up" ? 1 : -1, 0, 0.1, 0.5, 0.01, 0.3, 0],
      };
    });
    const report = walkForwardReport(samples, 3);
    expect(report.status).toBe("evaluated");
    expect(report.folds).toHaveLength(3);
    expect(report.folds.every((fold) => fold.trainCount < samples.length && fold.testCount > 0)).toBe(true);
    expect(walkForwardReport(samples.slice(0, 50)).status).toBe("insufficient_data");
  });
});
