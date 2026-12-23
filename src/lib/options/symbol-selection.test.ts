import { describe, expect, it } from "vitest";
import { normalizeOptionSymbol, symbolFromSearch, symbolUrl } from "./symbol-selection";
describe("options deep links", () => {
  it("supports both link conventions, normalizes symbols and preserves index roots", () => {
    expect(symbolFromSearch("?t=qqq")).toBe("QQQ");
    expect(symbolFromSearch("?s=_spx")).toBe("_SPX");
    expect(symbolFromSearch("?s=SPY&t=QQQ")).toBe("SPY");
    expect(symbolFromSearch("?s=invalid%2Fpath&t=NVDA")).toBe("NVDA");
    expect(symbolFromSearch("?s=bad%2Fpath")).toBeNull();
    expect(normalizeOptionSymbol(" brk.b ")).toBe("BRK.B");
  });
  it("canonicalizes links without losing other query parameters or hash", () => {
    expect(symbolUrl(new URL("https://tradehaxai.tech/command/?t=SPY&pop=1#test"), "QQQ").href).toBe("https://tradehaxai.tech/command/?pop=1&s=QQQ#test");
  });
});
