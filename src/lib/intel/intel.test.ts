import { describe, expect, it } from "vitest";
import { flowComponent, gammaComponent, marketPulse, volatilityComponent } from "./pulse";
import { pulseAsRating, rateTicker } from "./rating";
import { trackRecord } from "./track";

describe("Market Pulse", () => {
  it("scores 60% call premium at 75", () => {
    const day = { date: "2026-11-30", callPremium: 60, putPremium: 40, netGex: 1 };
    expect(flowComponent({ SPY: [day] }).score).toBe(75);
  });
  it("scores spot 1% above the flip at 65", () => {
    expect(gammaComponent({ date: "2026-11-30", spot: 100, flip: 99, netGex: 1 }).score).toBe(65);
  });
  it("uses the fixed IV scale until 20 sessions are stored", () => {
    expect(volatilityComponent(22, []).score).toBe(50);
  });
  it("needs two scored components", () => {
    const one = marketPulse([{ key: "flow", label: "Flow", score: 80, reading: "", formula: "", source: "" }], null);
    expect(one.score).toBeNull();
  });
  it("turns into takeaways for market-wide stories", () => {
    const pulse = marketPulse(
      [
        { key: "flow", label: "Flow", score: 80, reading: "calls", formula: "", source: "" },
        { key: "gamma", label: "Gamma", score: 30, reading: "below flip", formula: "", source: "" },
      ],
      null,
    );
    const rating = pulseAsRating(pulse);
    expect(rating.rating).toBe(5.5);
    expect(rating.bullish.map((factor) => factor.label)).toEqual(["Flow"]);
    expect(rating.bearish.map((factor) => factor.label)).toEqual(["Gamma"]);
  });
});

describe("Ticker rating", () => {
  it("refuses to rate with fewer than three factors", () => {
    expect(rateTicker({ symbol: "X", spot: 10, technicals: { sma50: 9 } }).rating).toBeNull();
  });
  it("is 5 + 5 × the weighted mean", () => {
    const rating = rateTicker({ symbol: "X", spot: 110, technicals: { sma50: 100, sma200: 90, ret1m: 0.1, rsi14: 75 }, options: [{ date: "d", spot: 110, callPremium: 75, putPremium: 25, netGex: 1, flip: 100 }] });
    expect(rating.rating).toBe(10);
    expect(rating.label).toBe("Bullish");
  });
});

describe("Track record", () => {
  it("shows no hit rate before 30 resolved calls", () => {
    const days = Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`2026-11-${String(index + 10).padStart(2, "0")}`, { pulse: 50, ratings: { A: 8 }, spots: { A: 100 + index } }]));
    const record = trackRecord({ days });
    expect(record.resolved).toBe(3);
    expect(record.hitRate).toBeNull();
  });
});

describe("retained market history", () => {
  it("excludes stale options and IV inputs from new scores and uses the universe quote", async () => {
    const { computeSnapshot } = await import("./snapshot-core");
    const { flowComponent, gammaComponent } = await import("./pulse");
    const day = { date: "2026-12-21", spot: 600, callPremium: 60, putPremium: 40, netGex: 1, flip: 590 };
    expect(flowComponent({ SPY: [day] }).score).not.toBeNull();
    expect(gammaComponent(day).score).not.toBeNull();
    const snap = computeSnapshot({
      technicals: null, options: { stale: true, series: { SPY: [day] } }, universe: { rows: [{ symbol: "SPY", price: 610 }] },
      iv: { meta: { stale: true }, rows: [{ symbol: "SPY", iv30: 0.2 }] }, ivHistory: { stale: true, series: { SPY: [] } },
      insiders: null, congress: null, earnings: null, shorts: null, ats: null, alerts: null, manifest: null,
    });
    expect(snap.spots.SPY).toBe(610);
    expect(snap.pulse.components.filter((part) => ["flow", "gamma", "volatility"].includes(part.key)).map((part) => part.score)).toEqual([null, null, null]);
  });
});
