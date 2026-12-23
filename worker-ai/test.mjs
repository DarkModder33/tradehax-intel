import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker, { buildPrompt, fallbackAnswer, mentioned } from "./index.js";

const ctx = process.env.CTX ? JSON.parse(readFileSync(process.env.CTX, "utf8")) : {generatedAt:"2026-12-23T14:00:00Z",pulse:{score:57,label:"Mixed",components:[]},tickers:{NVDA:{name:"NVIDIA Corporation",symbol:"NVDA",price:140,change:-1,rating:6,label:"Mixed",reasons:["Fixture factor"]},TSLA:{name:"Tesla Inc",symbol:"TSLA",price:350,change:1,rating:5,label:"Mixed",reasons:[]},AAPL:{name:"Apple Inc",symbol:"AAPL",price:250,change:1,rating:5,label:"Mixed",reasons:[]}},flow:[],events:[],earnings:[]};
assert.deepEqual(mentioned("why is NVDA down?", ctx), ["NVDA"]);
assert.deepEqual(mentioned("what about tesla and $aapl", ctx).sort(), ["AAPL", "TSLA"]);
assert.deepEqual(mentioned("is the market overbought", ctx), []);
const prompt = buildPrompt(ctx, ["NVDA"]);
assert.match(prompt, /NVDA \(NVIDIA/);
assert.ok(prompt.length < 9000, `prompt ${prompt.length} chars`);
assert.ok(buildPrompt(ctx, []).length < 12000);
assert.match(fallbackAnswer(ctx, ["NVDA"]), /Rules-based rating/);

global.fetch = async () => new Response(JSON.stringify(ctx), { status: 200 });
const { createD1 } = await import("../worker-api/test/d1-shim.mjs");
const { signToken, sessionPayload } = await import("../worker-api/src/session.js");
const kv = (seed = {}) => { const m = new Map(Object.entries(seed)); return { get: async k => m.get(k) ?? null, put: async(k,v)=>void m.set(k,v) }; };
const limiter = {limit:async()=>({success:true})};
const ai = {run:async()=>({response:"fine"})};
const makeEnv = (model=ai, seed={}) => ({AI:model,DB:createD1(),USAGE:kv(seed),LIMITER:limiter,SESSION_SECRET:"test-secret"});
const call = (origin,body,env={},ip="1.2.3.4",token) => worker.fetch(new Request("https://x/v1/chat",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json","CF-Connecting-IP":ip,...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)}),env);
const ask=async(env,ip="10.0.0.1",token)=> (await call("https://tradehaxai.tech",{question:"q"},env,ip,token)).json();
assert.equal((await call("https://evil.example",{question:"hi"})).status,403);
assert.equal((await ask({AI:ai,LIMITER:limiter})).reason,"quota-unavailable");
assert.equal((await ask({AI:ai,DB:createD1(),USAGE:kv()})).reason,"limiter-unavailable");
assert.equal((await ask(makeEnv({run:async(_model,input)=>({response:`ok ${input.messages.length}`})}))).answer,"ok 2");
assert.equal((await ask(makeEnv({run:async()=>({response:"DATA\nPulse is 57."})}))).answer,"Pulse is 57.");
const failure=await ask(makeEnv({run:async()=>{throw new Error("4006 quota")}}));assert.equal(failure.fallback,true);assert.equal(failure.remaining,4);
assert.equal((await call("https://tradehaxai.tech",{question:"x".repeat(20000)},makeEnv())).status,413);

const free = makeEnv();
const remaining=[];
for(let i=0;i<5;i++)remaining.push((await ask(free,`10.0.0.${i%2}`)).remaining);
assert.deepEqual(remaining,[4,4,3,3,2]);

// Parallel requests cannot race either daily allowance, even if the edge rate limiter allows them.
const race=makeEnv();const replies=await Promise.all(Array.from({length:20},()=>ask(race,"10.1.1.1")));
assert.equal(replies.filter(r=>!r.fallback).length,5);
assert.equal(replies.filter(r=>r.reason==="free-cap").length,15);
const day=new Date().toISOString().slice(0,10);
const legacy=makeEnv(ai,{[`day:${day}`]:"239"});
const {allowance}=await import("./index.js");
const priorKey=(await allowance({}, "10.9.0.1", null)).key;
const legacyUser=makeEnv(ai,{[priorKey]:"4"});
assert.equal((await ask(legacyUser,"10.9.0.1")).remaining,0);
assert.equal((await ask(legacyUser,"10.9.0.1")).reason,"free-cap");
const budget=await Promise.all(Array.from({length:10},(_,i)=>ask(legacy,`10.2.2.${i}`)));
assert.equal(budget.filter(r=>!r.fallback).length,1);
assert.equal(budget.filter(r=>r.reason==="quota").length,9);
assert.equal(legacy.DB.sqlite.prepare("SELECT n FROM ai_usage WHERE key=?").get(`global:${day}`).n,240);
await legacy.USAGE.put(`day:${day}`, "240");
assert.equal((await ask(legacy,"10.2.3.1")).reason,"quota");
assert.equal(legacy.DB.sqlite.prepare("SELECT n FROM ai_usage WHERE key=?").get(`global:${day}`).n,241);

const pro=makeEnv();
pro.DB.sqlite.prepare("INSERT INTO users (id,email,created_at,updated_at) VALUES (?,?,?,?)").run("u-pro","pro@example.invalid",1000,1000);
pro.DB.sqlite.prepare("INSERT INTO subscriptions (id,user_id,status,updated_at) VALUES (?,?,?,?)").run("sub-pro","u-pro","active",1000);
const token=await signToken(sessionPayload({id:"u-pro",session_version:1}),"test-secret");
for(let i=0;i<6;i++){const r=await ask(pro,`10.3.3.${i}`,token);assert.equal(r.plan,"pro");assert.equal(r.fallback,false);}
assert.equal((await ask(pro,"10.3.4.1",token.slice(0,-2)+"xx")).plan,"free");
const failed=makeEnv();failed.DB={prepare(){throw new Error("db unavailable")}};
assert.equal((await ask(failed)).reason,"quota-unavailable");
console.log("worker-ai tests passed; atomic quota, global migration, concurrency, fail-closed and request-size checks");
