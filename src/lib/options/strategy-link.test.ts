import { describe, expect, it } from "vitest";
import { strategyFromHash, strategyHash } from "./strategy-link";
import { encodeLegs, type StrategyLeg } from "./strategy";
import { symbolUrl } from "./symbol-selection";
const leg: StrategyLeg = { symbol: "SPY261231C00600000", right: "call", side: 1, strike: 600, premium: 2, quantity: 1 };
describe("symbol-scoped positions", () => {
  it("only loads a tagged strategy for its original ticker", () => {
    const hash = "#" + strategyHash("SPY", [leg], null);
    expect(strategyFromHash(hash, "SPY")).toEqual({ legs: [leg], hedge: null });
    expect(strategyFromHash(hash, "QQQ")).toBeNull();
    expect(strategyFromHash("#" + strategyHash("QQQ", [leg], null), "QQQ")).toBeNull();
  });
  it("accepts legacy links on the initial matching ticker, never on a later transition", () => {
    const legacy = "#legs=" + encodeLegs([leg]);
    expect(strategyFromHash(legacy, "SPY", true)?.legs).toEqual([leg]);
    expect(strategyFromHash(legacy, "QQQ", true)).toBeNull();
    expect(strategyFromHash(legacy, "SPY", false)).toBeNull();
    expect(symbolUrl(new URL("https://tradehaxai.tech/strategy/?s=SPY" + legacy), "QQQ").hash).toBe("");
  });
  it("rejects malformed contracts instead of crashing", () => {
    expect(strategyFromHash("#" + strategyHash("SPY", [{ ...leg, symbol: 4 } as unknown as StrategyLeg], null), "SPY")).toBeNull();
    expect(strategyFromHash("#" + strategyHash("QQQ", [{ ...leg, symbol: undefined }], null), "QQQ")).toBeNull();
  });
});
