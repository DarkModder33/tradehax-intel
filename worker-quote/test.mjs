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

// Exercise the restored production routes without contacting real upstreams.
const {default:worker, delayedChain, delayedExpirations} = await import("./index.js");
const snapshot={symbol:"SPY",source:"Cboe delayed",delay:"about 15 min",spot:600,asOf:"2026-12-23T15:00:00Z",contracts:[
  {expiry:"2026-12-23",right:"call",strike:599,bid:0,ask:2,iv:0.2,openInterest:0,volume:0,symbol:"SPY261223C00599000"},
  {expiry:"2026-12-23",right:"call",strike:605,bid:1,ask:3,iv:0.3,symbol:"SPY261223C00605000"},
  {expiry:"2026-12-24",right:"put",strike:600,bid:1,ask:2,iv:0.4,symbol:"SPY261224P00600000"},
]};
assert.deepEqual(delayedExpirations(snapshot,"SPY").expirations.map(x=>x.dte),[0,1]);
const c=delayedChain(snapshot,"SPY",{contractType:"CALL",strikeCount:1,range:"NTM"});
assert.equal(c.delayed,true);assert.equal(c.calls[0].contracts[0].oi,0);assert.equal(c.calls[0].contracts[0].iv,0.2);assert.equal(c.calls[0].dte,0);assert.equal(c.puts.length,0);
assert.equal(delayedChain(snapshot,"SPY",{contractType:"ALL",strikeCount:1,range:"SAK"}),null);
const urls=[];const cache=new Map();
global.caches={default:{match:async req=>cache.get(req.url)?.clone(),put:async(req,res)=>cache.set(req.url,res.clone())}};
global.fetch=async url=>{
 const u=String(url);urls.push(u.includes("apiKey=")?u.split("apiKey=")[0]:u);
 if(u.startsWith("https://api.schwabapi.com"))return new Response("",{status:401});
 if(u.includes("/v1/chain/SPY"))return Response.json({snapshot});
 if(u.includes("polygon.io"))return new Response("",{status:403});
 if(u.includes("coinbase.com")&&u.endsWith("/ticker"))return Response.json({price:"100",time:"2026-12-23T15:00:00Z",volume:"10"});
 if(u.includes("coinbase.com")&&u.endsWith("/stats"))return Response.json({open:"90",high:"110",low:"80",volume:"40"});
 if(u.includes("finance.yahoo.com")) return Response.json({chart:{result:[{meta:{regularMarketPrice:600,previousClose:590,regularMarketTime:1734966000}}]}});
 throw new Error("unexpected upstream");
};
const ctx={waitUntil:p=>void p.catch(()=>{})},env={SCHWAB_ACCESS_TOKEN:"test-token",POLYGON_API_KEY:"test-key",LIMITER:{limit:async()=>({success:true})}};
const call=async path=>worker.fetch(new Request("https://quote.example"+path,{headers:{Origin:"https://tradehaxai.tech"}}),env,ctx);
const exp=await call("/v1/expirations?symbol=SPY");assert.equal(exp.status,200);assert.equal((await exp.json()).source,"Cboe delayed");
const invalid=await call("/v1/chain?symbol=SPY&strikeCount=999");assert.equal(invalid.status,400);
const inst=await call("/v1/instrument?symbol=SPY");assert.equal(inst.status,503);assert.equal(inst.headers.get("Cache-Control"),"no-store");
const eq=await (await call("/v1/quote?symbols=SPY,QQQ")).json();assert.equal(eq.quotes.SPY.source,"Yahoo");assert.equal(eq.quotes.QQQ.source,"Yahoo");assert.equal(urls.filter(u=>u.includes("/QQQ/quotes")).length,1);
const crypto=await (await call("/v1/crypto?symbols=BTC,ETH,SOL")).json();assert.equal(crypto.quotes.ETH.source,"Coinbase");assert.equal(Object.keys(crypto.quotes).length,3);assert.equal(crypto.source,"Coinbase");assert.equal(urls.filter(u=>u.includes("polygon.io")).length,3);
assert.ok((await (await call("/v1/crypto/universe")).json()).symbols.includes("BTC"));
assert.equal(delayedChain(snapshot,"SPY",{contractType:"ALL",strikeCount:1,range:"ALL"}),null);
const {polygonTimestamp,yahooMarketStatus,schwabMarketSession}=await import("./index.js");
assert.equal(schwabMarketSession({date:"2026-12-23",isOpen:false,sessionHours:{regularMarket:[{start:"2026-12-23T14:30:00Z",end:"2026-12-23T18:00:00Z"}]}},new Date("2026-12-23T19:00:00Z")),"closed");
assert.equal(polygonTimestamp(1798038000000000000),"2026-12-23T15:00:00.000Z");
assert.equal(yahooMarketStatus({currentTradingPeriod:{regular:{start:1798038000,end:1798059600}}},new Date("2026-12-24T15:00:00Z")),"closed");
assert.equal((await worker.fetch(new Request("https://quote.example/v1/quote?symbols=SPY"),{...env,LIMITER:{limit:async()=>({success:false})}},ctx)).status,429);
console.log("Worker quote integration tests passed (fallback, validation, cache, provider degradation)");
// A successful Schwab response uses these documented chain aliases.
global.fetch=async()=>Response.json({status:"SUCCESS",underlying:{last:600},callExpDateMap:{"2026-12-23:0":{"600":[{strikePrice:600,bid:1,ask:2,last:1.5,mark:1.5,volatility:25,inTheMoney:true}]}}});
const primary=await (await call("/v1/chain?symbol=SPY&strikeCount=2&contractType=CALL")).json();
assert.equal(primary.source,"Schwab");
assert.deepEqual([primary.calls[0].contracts[0].bid,primary.calls[0].contracts[0].ask,primary.calls[0].contracts[0].last,primary.calls[0].contracts[0].mark,primary.calls[0].contracts[0].iv,primary.calls[0].contracts[0].inTheMoney],[1,2,1.5,1.5,.25,true]);
