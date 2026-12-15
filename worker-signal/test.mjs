import { buildDesk } from "./index.js";

const desk = await buildDesk(process.argv[2] ?? "NVDA");
if (!desk.ok || !(desk.price > 0) || !desk.record) {
  console.error(desk);
  process.exit(1);
}
console.log(JSON.stringify({
  symbol: desk.symbol,
  price: desk.price,
  changePct: desk.changePct,
  call: desk.call,
  forecastPct: desk.forecastPct,
  hitRate: desk.record.hitRate,
  calls: desk.record.calls,
  weights: desk.weights,
}, null, 2));
