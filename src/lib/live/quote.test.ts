import { describe, expect, it } from "vitest";
import { etTime, quoteView, type LiveQuote } from "./quote";

const base: LiveQuote = {
  symbol: "AAPL",
  source: "Nasdaq",
  marketStatus: "pre",
  regularClose: 354,
  regularCloseTime: "2026-11-30T21:00:00.000Z",
  regularChange: -4.54,
  regularChangePct: -1.266,
  prevClose: 358.54,
  ext: { price: 351.03, time: "2026-12-01T14:28:00.000Z", change: -2.97, changePct: -0.84 },
  fetchedAt: "2026-12-01T14:28:10.000Z",
};

describe("quoteView", () => {
  it("leads with the pre-market price and keeps the close beside it", () => {
    const view = quoteView(base, "pre")!;
    expect(view.price).toBe(351.03);
    expect(view.changePct).toBe(-0.84);
    expect(view.label).toBe("Pre-market");
    expect(view.close?.price).toBe(354);
  });
  it("uses the live last trade in the regular session", () => {
    const view = quoteView({ ...base, marketStatus: "regular", regularClose: 350.98, regularChange: -3.02, regularChangePct: -0.85, prevClose: 354, ext: null }, "regular")!;
    expect(view.price).toBe(350.98);
    expect(view.label).toBe("Market open");
    expect(view.close).toBeNull();
  });
  it("labels after-hours trades", () => {
    expect(quoteView({ ...base, marketStatus: "post" }, "post")!.label).toBe("After-hours");
  });
  it("shows the close as the headline when closed, with the after-hours trade as a note", () => {
    const view = quoteView(base, "closed")!;
    expect(view.price).toBe(354);
    expect(view.extNote?.price).toBe(351.03);
  });
  it("says so when there is no pre-market trade yet", () => {
    const view = quoteView({ ...base, ext: null }, "pre")!;
    expect(view.price).toBe(354);
    expect(view.label).toMatch(/no trades yet/);
  });
  it("returns null for an errored quote", () => {
    expect(quoteView({ ...base, error: "down" }, "pre")).toBeNull();
  });
});

describe("etTime", () => {
  it("drops the date for today and keeps it otherwise", () => {
    const now = new Date("2026-12-01T14:30:00Z");
    expect(etTime("2026-12-01T14:28:00Z", now)).toBe("9:28 AM ET");
    expect(etTime("2026-11-30T21:00:00Z", now)).toBe("Nov 30, 4:00 PM ET");
  });
});
