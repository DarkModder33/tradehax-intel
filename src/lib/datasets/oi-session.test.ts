import { describe, expect, it } from "vitest";
import { observedContracts, observedOi, oiCollectionDay, updateOiState } from "./oi-session";

const call = "SPY261231C00600000";
const put = "SPY261231P00600000";
const observe = (n: number, source = "Cboe delayed", symbol = "SPY") => ({ symbol, source, contracts: { [call]: n } });
describe("daily open-interest comparisons", () => {
  it("keeps a fixed prior-session baseline across repeated polls in the same session", () => {
    const monday = updateOiState(null, [observe(100)], "2026-12-21");
    const tuesday = updateOiState(monday.state, [observe(150)], "2026-12-22");
    expect(tuesday.rows).toEqual([{ symbol: call, previous: 100, current: 150, change: 50, baselineDay: "2026-12-21", source: "Cboe delayed" }]);
    const repeat = updateOiState(tuesday.state, [observe(150)], "2026-12-22");
    expect(repeat.rows).toEqual(tuesday.rows);
    const later = updateOiState(repeat.state, [observe(130)], "2026-12-22");
    expect(later.rows[0]).toMatchObject({ previous: 100, current: 130, change: 30 });
    const wednesday = updateOiState(later.state, [observe(140)], "2026-12-23");
    expect(wednesday.rows[0]).toMatchObject({ previous: 130, current: 140, change: 10, baselineDay: "2026-12-22" });
  });

  it("never compares different providers or undated legacy snapshots", () => {
    const legacy = updateOiState({ snapshot: { [call]: 100 } }, [observe(120)], "2026-12-21");
    expect(legacy.compared).toBe(0);
    const changedProvider = updateOiState(legacy.state, [observe(0, "Alpaca indicative")], "2026-12-22");
    expect(changedProvider.rows).toEqual([]);
    expect(changedProvider.compared).toBe(0);
    expect(changedProvider.fetched).toBe(1);
  });

  it("retains absent symbols, compares only overlapping contracts, and accepts explicit zero", () => {
    const first = updateOiState(null, [{ ...observe(100), contracts: { [call]: 100, [put]: 200 } }], "2026-12-21");
    const missed = updateOiState(first.state, [], "2026-12-22");
    expect(missed.state).toEqual(first.state);
    const restored = updateOiState(missed.state, [observe(0)], "2026-12-22");
    expect(restored.compared).toBe(1);
    expect(restored.rows).toHaveLength(1);
    expect(restored.rows[0]).toMatchObject({ previous: 100, current: 0, change: -100 });
    const older = updateOiState(restored.state, [observe(4)], "2026-12-21");
    expect(older.state).toEqual(restored.state);
  });

  it("distinguishes missing values and invalid values from observed zeros", () => {
    expect([null, undefined, "", " ", false, -1, 1.5, "no", Infinity].map(observedOi)).toEqual(Array(9).fill(null));
    expect([0, "0", 51, "42"].map(observedOi)).toEqual([0, 0, 51, 42]);
    expect(observedContracts([{ option: call, open_interest: 0 }, { option: put, open_interest: null }, { option: "INVALID", open_interest: 100 }])).toEqual({ [call]: 0 });
  });

  it("keeps the ET trading date across UTC midnight and Saturday", () => {
    expect(oiCollectionDay(new Date("2026-12-23T02:00:00Z"))).toBe("2026-12-22");
    expect(oiCollectionDay(new Date("2026-12-26T18:00:00Z"))).toBe("2026-12-24");
  });

  it("does not use exchange holidays as new baseline dates", () => {
    expect(oiCollectionDay(new Date("2026-12-25T15:00:00Z"))).toBe("2026-12-24");
    expect(oiCollectionDay(new Date("2027-03-26T15:00:00Z"))).toBe("2027-03-25");
    expect(oiCollectionDay(new Date("2027-12-31T15:00:00Z"))).toBe("2027-12-31");
  });

  it("recovers from malformed persisted history without losing valid symbols", () => {
    const first = updateOiState(null, [observe(100)], "2026-12-21");
    const mixed = { version: 2, symbols: { ...first.state.symbols, QQQ: { latest: null }, NVDA: { latest: { day: "not a date" } } } };
    const next = updateOiState(mixed, [observe(120), { symbol: "QQQ", source: "Cboe delayed", contracts: { QQQ261231C00500000: 10 } }], "2026-12-22");
    expect(next.rows[0]).toMatchObject({ previous: 100, current: 120 });
    expect(next.state.symbols.QQQ.latest.day).toBe("2026-12-22");
    expect(next.state.symbols.NVDA).toBeUndefined();
  });

  it("fails closed for dates beyond the published exchange calendar", () => {
    expect(() => oiCollectionDay(new Date("2029-01-01T15:00:00Z"))).toThrow(/calendar unavailable/);
  });

  it("distinguishes a valid zero-change comparison from insufficient coverage", () => {
    const first = updateOiState(null, [observe(100)], "2026-12-21");
    const same = updateOiState(first.state, [observe(100)], "2026-12-22");
    expect(same).toMatchObject({ fetched: 1, comparedSymbols: 1, compared: 1, changed: 0, rows: [] });
  });
});
