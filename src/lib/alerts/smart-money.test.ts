import { describe, expect, it } from "vitest";
import type { Alert } from "./feed";
import { SMART_MONEY_RULES, feedContext, smartMoneyScore } from "./smart-money";

const make = (id: string, amount: number, over: Partial<Alert> = {}): Alert => ({
  id,
  at: "2026-11-30T15:00:00.000Z",
  ticker: "NVDA",
  type: "sweep",
  label: "Call sweep",
  value: "$1.0M",
  detail: "",
  sentiment: "Bullish",
  source: "test",
  href: "/alerts/",
  amount,
  flow: { expiry: "2026-12-04", strike: 150, right: "call", side: "ASK", size: 1000 },
  ...over,
});

describe("Smart Money Score", () => {
  it("rules add up to 100", () => {
    expect(SMART_MONEY_RULES.reduce((sum, rule) => sum + rule.points, 0)).toBe(100);
  });
  it("scores a large, urgent, repeated ask-side sweep at 100", () => {
    const small = [1, 2, 3, 4].map((n) => make(`s${n}`, 200_000, { at: `2026-11-30T1${n}:00:00.000Z` }));
    const big = make("big", 2_000_000);
    const score = smartMoneyScore(big, feedContext([big, ...small]))!;
    expect(score.score).toBe(100);
    expect(score.checks.every((check) => check.passed)).toBe(true);
    expect(score.summary).toBe("Large bullish call sweep in NVDA: $2.0M of the Dec 4 150C bought at the ask, expiring within 4 days, with 4 similar prints in 24 hours.");
  });
  it("gives mid-market blocks no side points and needs a baseline for size", () => {
    const block = make("b", 600_000, { type: "block", flow: { expiry: "2027-06-18", strike: 150, right: "put", side: "MID", size: 50 }, sentiment: "Neutral" });
    const score = smartMoneyScore(block, feedContext([block]))!;
    expect(score.score).toBe(10);
    expect(score.checks.find((check) => check.key === "size")?.note).toBe("Too few prints for a baseline");
  });
  it("does not score filings or off-exchange prints", () => {
    expect(smartMoneyScore(make("i", 1e6, { type: "insider" }), feedContext([]))).toBeNull();
    expect(smartMoneyScore(make("d", 1e8, { type: "darkpool" }), feedContext([]))).toBeNull();
  });
});
