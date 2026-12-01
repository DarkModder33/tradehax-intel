import { describe, expect, it } from "vitest";
import { annualSaving, can, chargeLine, COMPARE, PRO_FEATURES, type Feature } from "./plans";
import { readCachedPlan, planFromAccount } from "./store";

describe("plans", () => {
  it("annual saves 28% ($99) against monthly", () => {
    expect(annualSaving()).toEqual({ dollars: 99, percent: 28, perMonth: 20.75 });
  });
  it("every Pro feature is locked on free and open on Pro", () => {
    for (const feature of Object.keys(PRO_FEATURES) as Feature[]) {
      expect(can("free", feature)).toBe(false);
      expect(can("pro", feature)).toBe(true);
    }
  });
  it("discloses the first charge date and amount", () => {
    expect(chargeLine("month", new Date("2026-12-01T15:00:00Z"))).toBe("$0 today. On December 8, 2026 you'll be charged $29 for the month, then every month until you cancel.");
    expect(chargeLine("year", new Date("2026-12-01T15:00:00Z"))).toContain("$249 for the year");
  });
  it("never claims real-time data", () => {
    expect(JSON.stringify(COMPARE).toLowerCase()).not.toContain("real-time");
  });
});

describe("account store helpers", () => {
  it("only trusts a cached Pro plan until it expires", () => {
    const now = Date.parse("2026-12-01T00:00:00Z");
    expect(readCachedPlan(JSON.stringify({ plan: "pro", until: now + 1000 }), now)).toBe("pro");
    expect(readCachedPlan(JSON.stringify({ plan: "pro", until: now - 1 }), now)).toBe("free");
    expect(readCachedPlan("garbage", now)).toBe("free");
    expect(readCachedPlan(null, now)).toBe("free");
  });
  it("maps an account response to a plan", () => {
    expect(planFromAccount({ signedIn: true, plan: "pro" })).toBe("pro");
    expect(planFromAccount({ signedIn: false, plan: "pro" })).toBe("free");
    expect(planFromAccount(null)).toBe("free");
  });
});
