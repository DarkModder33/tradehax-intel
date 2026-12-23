import assert from "node:assert/strict";
import { featuresAt } from "./index.js";
// An exact matching return on an earlier date must not be mistaken for the most
// recent market return when that bar's market observation is missing.
const bars=Array.from({length:65},(_,i)=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),close:100*1.01**i}));
const spy=new Map(bars.slice(0,-1).map((bar,i)=>[bar.date,100*(i%2===0?1.005:1.02)**(i/10+1)]));
const feature=featuresAt({symbol:"NVDA",bars},spy,bars.length-1);
assert.ok(feature);assert.equal(feature.lastResid,null);
for(const [key,value] of Object.entries(feature))if(key!=="lastResid")assert.ok(Number.isFinite(value));
console.log("signal missing-day regression passed");
