import { describe, expect, it } from "vitest";
import { journalStats, parseTrades, tradePnl, type Trade } from "./trade-journal";

const base: Omit<Trade, "id"> = { opened: "2026-11-02", symbol: "NVDA", side: "long", kind: "stock", qty: 10, entry: 100 };

describe("trade journal", () => {
  it("computes long, short and option P&L", () => {
    expect(tradePnl({ ...base, id: "a", exit: 110 })).toBe(100);
    expect(tradePnl({ ...base, id: "b", side: "short", exit: 110 })).toBe(-100);
    expect(tradePnl({ ...base, id: "c", kind: "call", qty: 2, entry: 1.5, exit: 2 })).toBe(100);
    expect(tradePnl({ ...base, id: "d" })).toBeNull();
  });
  it("summarizes closed trades only", () => {
    const stats = journalStats([
      { ...base, id: "a", exit: 110, closed: "2026-11-03", setup: "Breakout" },
      { ...base, id: "b", exit: 95, closed: "2026-11-04", setup: "Breakout" },
      { ...base, id: "c", exit: 120, closed: "2026-11-05", setup: "Flow follow" },
      { ...base, id: "d" },
    ]);
    expect(stats.closed).toBe(3);
    expect(stats.open).toBe(1);
    expect(stats.winRate).toBeCloseTo(2 / 3);
    expect(stats.pnl).toBe(250);
    expect(stats.profitFactor).toBe(6);
    expect(stats.equity.map((point) => point.value)).toEqual([100, 50, 250]);
    expect(stats.bySetup[0]).toMatchObject({ setup: "Flow follow", pnl: 200 });
  });
  it("drops malformed stored rows", () => {
    expect(parseTrades('[{"id":"x","symbol":"A","entry":1,"qty":1,"side":"long"},{"id":3}]')).toHaveLength(1);
    expect(parseTrades("not json")).toEqual([]);
  });
});
