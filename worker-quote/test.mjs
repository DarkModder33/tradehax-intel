// node worker-quote/test.mjs
import assert from "node:assert/strict";
import { normalizeNasdaq, parseNasdaqTime, sessionAt, nasdaqSession, marketSession } from "./index.js";

// Pre-market AAPL, Dec 1 2026 (captured from Nasdaq at 9:28 AM ET).
const pre = normalizeNasdaq(
  { lastSalePrice: "$351.03", netChange: "-2.97", percentageChange: "-0.84%", lastTradeTimestamp: "Dec 1, 2026 9:28 AM ET" },
  { lastSalePrice: "$354.00", netChange: "-4.54", percentageChange: "-1.27%", lastTradeTimestamp: "Closed at Nov 30, 2026 4:00 PM ET" },
  "pre",
);
assert.equal(pre.regularClose, 354);
assert.equal(pre.prevClose, 358.54);
assert.equal(pre.ext.price, 351.03);
assert.equal(pre.ext.change, -2.97);
assert.equal(pre.ext.time, "2026-12-01T14:28:00.000Z");
assert.equal(pre.regularCloseTime, "2026-11-30T21:00:00.000Z");

// ETF: Nasdaq-venue last at 4:00 (731.66) differs from the official close (735.43 - 2.51 = 732.92).
const spy = normalizeNasdaq(
  { lastSalePrice: "$735.43", netChange: "+2.51", percentageChange: "+0.34%", lastTradeTimestamp: "Dec 1, 2026 9:29 AM ET" },
  { lastSalePrice: "$731.66", netChange: "+3.34", percentageChange: "+0.46%", lastTradeTimestamp: "Closed at Nov 30, 2026 4:00 PM ET" },
  "pre",
);
assert.equal(spy.regularClose, 732.92);
assert.equal(spy.prevClose, 728.32);

// Regular session: no secondary block.
const reg = normalizeNasdaq({ lastSalePrice: "$350.98", netChange: "-3.02", percentageChange: "-0.85%", lastTradeTimestamp: "Dec 1, 2026 9:30 AM ET" }, null, "regular");
assert.equal(reg.ext, null);
assert.equal(reg.prevClose, 354);
assert.equal(reg.live, true);

assert.equal(sessionAt(new Date("2026-12-01T14:28:00Z")), "pre");
assert.equal(sessionAt(new Date("2026-12-01T14:30:00Z")), "regular");
assert.equal(sessionAt(new Date("2026-12-01T21:00:00Z")), "post");
assert.equal(sessionAt(new Date("2026-12-02T01:00:00Z")), "closed");
assert.equal(sessionAt(new Date("2026-12-05T15:00:00Z")), "closed");
assert.equal(sessionAt(new Date("2026-07-01T13:29:00Z")), "pre");
assert.equal(sessionAt(new Date("2026-07-01T13:30:00Z")), "regular");
assert.equal(parseNasdaqTime("Jul 1, 2026 9:28 AM ET"), "2026-07-01T13:28:00.000Z");
assert.equal(nasdaqSession("Open"), "regular");
assert.equal(nasdaqSession("Pre-Market"), "pre");
assert.equal(nasdaqSession("After-Hours"), "post");
assert.equal(marketSession(new Date("2026-11-26T15:00:00Z"), [{ marketStatus: "closed" }]), "closed");
console.log("worker-quote tests passed");
