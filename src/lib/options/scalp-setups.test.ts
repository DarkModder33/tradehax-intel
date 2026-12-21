import { describe, expect, it } from "vitest";
import { evaluateScalpSetups, SCALP_SETUPS, type ScalpContext } from "./scalp-setups";

const ready: ScalpContext = {
  symbol: "SPY",
  marketOpen: true,
  minutesToClose: 120,
  positiveGamma: true,
  feeds: {
    "options-chain": true,
    "live-quote": true,
    "intraday-bars": true,
    vwap: true,
    "option-nbbo": true,
    "opra-flow": true,
    "order-flow": true,
    calendar: true,
    "live-iv": true,
  },
};

describe("scalp setup gates", () => {
  it("defines all ten playbooks without treating feed completeness as an entry signal", () => {
    expect(SCALP_SETUPS).toHaveLength(10);
    const results = evaluateScalpSetups(ready);
    expect(results).toHaveLength(10);
    expect(results.every((result) => result.status !== "ENTRY CONFIRMED")).toBe(true);
    expect(results[0].status).toBe("ENTRY UNCONFIRMED");
    expect(results[1].status).toBe("BLOCKED");
  });

  it("blocks positive-gamma fades in negative gamma and negative-gamma breakouts in positive gamma", () => {
    const negative = evaluateScalpSetups({ ...ready, positiveGamma: false });
    expect(negative[0]).toMatchObject({ status: "BLOCKED" });
    expect(negative[0].reasons).toContain("Blocked: short-premium/positive-gamma setup while estimated net GEX is negative.");
    expect(negative[1].status).toBe("ENTRY UNCONFIRMED");

    const positive = evaluateScalpSetups(ready);
    expect(positive[1]).toMatchObject({ status: "BLOCKED" });
  });

  it("requires the underlying universe, market hours and setup-specific streams", () => {
    const result = evaluateScalpSetups({
      ...ready,
      symbol: "AAPL",
      marketOpen: false,
      minutesToClose: null,
      feeds: { "options-chain": true },
    });
    expect(result[0].status).toBe("BLOCKED");
    expect(result[0].reasons).toContain("Underlying is outside the configured liquid universe (SPY, QQQ, SPX).");
    expect(result[0].reasons).toContain("Regular US equity session is closed.");
    expect(result[0].reasons).toContain("Missing: Fresh underlying quote.");
  });

  it("applies the 45-minute directional cutoff", () => {
    const results = evaluateScalpSetups({ ...ready, minutesToClose: 30 });
    expect(results[1].status).toBe("BLOCKED");
    expect(results[2].status).toBe("BLOCKED");
    expect(results[0].status).toBe("ENTRY UNCONFIRMED");
  });
});
