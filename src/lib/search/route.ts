/** Plain-English search → a filtered page. Pure, so it is unit tested and runs in the browser. */
export interface SearchRoute {
  href: string;
  label: string;
  /** Short explanation of how the query was read. */
  reason: string;
}

const SECTORS: [RegExp, string][] = [
  [/\b(tech|technology|software|semis?|semiconductors?|chips?)\b/, "Technology"],
  [/\b(banks?|financials?|finance)\b/, "Finance"],
  [/\b(energy|oil)\b/, "Energy"],
  [/\b(health|healthcare|pharma|biotech)\b/, "Health Care"],
  [/\b(consumer|retail)\b/, "Consumer Discretionary"],
];

const STOP = new Set(["A", "I", "AM", "AN", "AND", "ARE", "AT", "BE", "BY", "DO", "FOR", "IN", "IS", "IT", "ME", "MY", "OF", "ON", "OR", "SO", "THE", "TO", "UP", "US", "WE", "WHY", "ALL", "ANY", "NEW", "NOW", "TOP", "BIG", "DAY", "OUT", "HOW", "WHAT", "BEST"]);

/** Tickers mentioned in a query: $NVDA anywhere, or a bare word that is a known symbol. */
export function tickersIn(query: string, known: readonly string[]): string[] {
  const out = new Set<string>();
  for (const match of query.matchAll(/\$([A-Za-z]{1,5})\b/g)) out.add(match[1].toUpperCase());
  const set = new Set(known);
  for (const word of query.split(/[^A-Za-z.]+/)) {
    const upper = word.toUpperCase().replace(".", "");
    if (upper.length >= 1 && set.has(upper) && (word === word.toUpperCase() || !STOP.has(upper))) out.add(upper);
  }
  return [...out].filter((symbol) => !STOP.has(symbol) || query.includes(`$${symbol}`) || query.includes(symbol));
}

export function routeQuery(raw: string, known: readonly string[]): SearchRoute[] {
  const query = raw.trim();
  if (!query) return [];
  const q = query.toLowerCase();
  const routes: SearchRoute[] = [];
  const tickers = tickersIn(query, known);
  const why = /\b(why|what'?s|what is|happening|going on|news|down|up|moving|dump|rip|rall(y|ied)|drop(ped)?|crash)\b/.test(q);

  for (const symbol of tickers.slice(0, 3)) {
    routes.push({ href: `/ticker/${symbol}/`, label: `${symbol} intelligence page`, reason: `Mentions ${symbol}` });
    if (why) routes.push({ href: `/terminal/?q=${encodeURIComponent(query)}`, label: `Ask the AI analyst: “${query}”`, reason: "Reads as a question" });
  }

  const params = new URLSearchParams();
  const types: string[] = [];
  if (/\bsweeps?\b/.test(q)) types.push("sweep");
  if (/\bblocks?\b/.test(q)) types.push("block");
  if (/\b(dark ?pools?|off[- ]?exchange|ats)\b/.test(q)) types.push("darkpool");
  if (/\binsiders?\b|form 4/.test(q)) types.push("insider");
  if (/\b(congress|senators?|politicians?|pelosi|house members?)\b/.test(q)) types.push("congress");
  if (/\bgamma flips?\b/.test(q)) types.push("gamma-flip");
  if (/\bshort (interest|squeeze)\b/.test(q)) types.push("short");
  if (/\bunusual\b|\bspikes?\b/.test(q)) types.push("flow-spike");
  const flowWords = /\b(flow|options?|calls?|puts?|premium|smart money|whales?|unusual)\b/.test(q);
  if (flowWords && !types.length) types.push("sweep", "block");
  if (types.length) params.set("type", [...new Set(types)].join(","));
  if (/\b(calls?|bullish|long|buying)\b/.test(q)) params.set("side", "Bullish");
  else if (/\b(puts?|bearish|short(ing)?|selling)\b/.test(q) && !types.includes("short")) params.set("side", "Bearish");
  if (/\b(best|top|biggest|largest|highest|strongest|smart money)\b/.test(q)) params.set("sort", "score");
  if (/\b(0 ?dte|today|this week|weeklies|short[- ]dated)\b/.test(q) && flowWords) params.set("expiry", "7");
  const million = /\$?(\d+(?:\.\d+)?)\s*(m|mm|million)\b/.exec(q);
  if (million) {
    const value = Number(million[1]) * 1e6;
    params.set("premium", value >= 5e6 ? "5000000" : value >= 1e6 ? "1000000" : "500000");
  } else if (/\b(big|large|huge|whales?)\b/.test(q) && flowWords) params.set("premium", "1000000");
  for (const [pattern, sector] of SECTORS) if (pattern.test(q)) { params.set("sector", sector); break; }
  if (/\b(mega ?caps?)\b/.test(q)) params.set("cap", "mega");
  else if (/\b(small ?caps?)\b/.test(q)) params.set("cap", "small");
  if (tickers.length === 1 && params.size) params.set("t", tickers[0]);
  if (params.size) {
    routes.push({ href: `/alerts/?${params.toString().replace(/%2C/g, ",")}`, label: "Filtered smart money alerts", reason: describe(params) });
  }

  const pages: [RegExp, string, string][] = [
    [/\b(gamma|gex|dealer|market makers?|hedg)/, "/gex/", "Gamma map"],
    [/\b(market pulse|sentiment|tide|mood|risk[- ]on|risk[- ]off)\b/, "/tide/", "Market Pulse & tide"],
    [/\bearnings?\b/, "/earnings/", "Earnings moves"],
    [/\b(sector|rotation)\b/, "/rotation/", "Sector rotation"],
    [/\b(vol|volatility|iv|vix)\b/, "/vol/", "Volatility"],
    [/\b(news|stories|headlines)\b/, "/news/", "News desk"],
    [/\b(congress|senators?|politicians?)\b/, "/congress/", "Congress trades"],
    [/\binsiders?\b/, "/insiders/", "Insider filings"],
    [/\b(screen|screener|movers?|gainers|losers)\b/, "/screener/", "Movers"],
    [/\b(outlook|today|tomorrow|plan)\b/, "/outlook/", "Daily outlook"],
    [/\b(how|methodology|formula|calculated|score)\b/, "/about/methodology/", "Methodology"],
  ];
  for (const [pattern, href, label] of pages) if (pattern.test(q) && !routes.some((route) => route.href === href)) routes.push({ href, label, reason: "Topic match" });

  if (!routes.length && query.split(/\s+/).length >= 3) {
    routes.push({ href: `/terminal/?q=${encodeURIComponent(query)}`, label: `Ask the AI analyst: “${query}”`, reason: "No page matched; the analyst can read the data" });
  }
  return routes;
}

function describe(params: URLSearchParams): string {
  const bits: string[] = [];
  if (params.get("type")) bits.push(params.get("type")!.split(",").join(" + "));
  if (params.get("side")) bits.push(params.get("side")!.toLowerCase());
  if (params.get("sector")) bits.push(params.get("sector")!);
  if (params.get("cap")) bits.push(`${params.get("cap")} cap`);
  if (params.get("expiry")) bits.push(`≤${params.get("expiry")} DTE`);
  if (params.get("premium")) bits.push(`$${Number(params.get("premium")) / 1e6}M+`);
  if (params.get("sort") === "score") bits.push("highest score first");
  if (params.get("t")) bits.push(params.get("t")!);
  return bits.join(" · ");
}
