import { describe, expect, it } from "vitest";
import { routeQuery, tickersIn } from "./route";

const KNOWN = ["SPY", "NVDA", "AAPL", "TSLA", "V", "MA", "KO", "BA"];

describe("routeQuery", () => {
  it("routes best call flow today to scored bullish sweeps and blocks", () => {
    const routes = routeQuery("best call flow today", KNOWN);
    expect(routes[0].href).toBe("/alerts/?type=sweep,block&side=Bullish&sort=score&expiry=7");
  });
  it("routes dark pools this week to off-exchange alerts", () => {
    expect(routeQuery("dark pools this week", KNOWN)[0].href).toBe("/alerts/?type=darkpool");
  });
  it("sends why-questions about a ticker to its page and the analyst", () => {
    const routes = routeQuery("why is NVDA down", KNOWN);
    expect(routes[0].href).toBe("/ticker/NVDA/");
    expect(routes[1].href).toBe("/terminal/?q=why%20is%20NVDA%20down");
  });
  it("reads premium sizes and sectors", () => {
    expect(routeQuery("$5M put flow in tech", KNOWN)[0].href).toBe("/alerts/?type=sweep,block&side=Bearish&premium=5000000&sector=Technology");
  });
  it("does not read common words as tickers", () => {
    expect(tickersIn("is ma going up or ko", KNOWN)).toEqual(["MA", "KO"]);
    expect(tickersIn("what is the best way", KNOWN)).toEqual([]);
  });
  it("falls back to the analyst for open questions", () => {
    expect(routeQuery("is the market overheated right now", KNOWN).at(-1)?.href).toContain("/terminal/?q=");
  });
});
