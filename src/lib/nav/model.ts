import { TRIAL_DAYS } from "@/lib/account/plans";

export interface NavItem {
  href: string;
  label: string;
  keywords?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Top-level sections. A group with one item renders as a plain link. `hint` is the trader-speak line. */
export interface NavItemHint extends NavItem {
  hint?: string;
}

export const NAV_GROUPS: (NavGroup & { items: NavItemHint[] })[] = [
  {
    label: "Markets",
    items: [
      { href: "/", label: "My desk", hint: "Home: your names, the pulse and top flow", keywords: "home start" },
      { href: "/markets/", label: "Overview", hint: "Indexes, sectors and rates at a glance" },
      { href: "/screener/", label: "Movers", hint: "Most active and biggest moves today", keywords: "most active screener" },
      { href: "/map/", label: "Heatmap", hint: "Who is green, who is red" },
      { href: "/watchlist/", label: "Watchlists", hint: "Your names, saved on this device" },
      { href: "/outlook/", label: "Daily outlook", hint: "The morning brief, rebuilt every data run" },
      { href: "/tide/", label: "Market Pulse & tide", hint: "One score for the tape" },
      { href: "/macro/", label: "Macro", hint: "Rates, spreads and the Fed" },
      { href: "/calendar/", label: "Economic calendar" },
      { href: "/seasonality/", label: "Seasonality" },
      { href: "/etf/", label: "ETF flows" },
      { href: "/spx/", label: "SPX" },
      { href: "/chart/", label: "Chart" },
      { href: "/desk/", label: "Signal desk", keywords: "dashboard timeframe" },
      { href: "/command/", label: "Command", hint: "Levels, net premium and flow on one screen", keywords: "command levels walls tide terminal" },
      { href: "/journal/", label: "Trade journal", hint: "Log trades and review them" },
      { href: "/portfolio/", label: "Portfolio" },
      { href: "/workspace/", label: "Workspace" },
    ],
  },
  {
    label: "Flow",
    items: [
      { href: "/alerts/", label: "Smart money alerts", hint: "Every print scored 0-100 with its reasons", keywords: "alerts score" },
      { href: "/flow/", label: "Options flow", hint: "Track where smart money is positioning", keywords: "tape" },
      { href: "/offex/", label: "Dark pool", hint: "Big off-exchange prints" },
      { href: "/alerts/?type=sweep", label: "Sweep scanner", hint: "Urgent orders swept across exchanges" },
      { href: "/alerts/?type=block", label: "Blocks", hint: "Single large prints" },
      { href: "/flow/alerts/", label: "Unusual activity" },
      { href: "/flow/hot/", label: "Hot contracts" },
      { href: "/flow/interval/", label: "Interval" },
      { href: "/flow/history/", label: "History" },
      { href: "/alerts/rules/", label: "Alert rules" },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { href: "/terminal/", label: "AI Analyst", hint: "Ask the TradeHax AI Terminal", keywords: "ai chat terminal assistant" },
      { href: "/news/", label: "Market news", hint: "Desk stories with AI takeaways" },
      { href: "/tickers/", label: "Ticker pages", hint: "A mini terminal for every covered name", keywords: "stocks symbols" },
      { href: "/earnings/", label: "Earnings", hint: "Implied vs actual moves" },
      { href: "/insiders/", label: "Insider trades", hint: "Form 4 buys and sells" },
      { href: "/congress/", label: "Congress trades", hint: "House disclosures" },
      { href: "/institutions/", label: "13F filings" },
      { href: "/shorts/", label: "Short interest" },
    ],
  },
  {
    label: "Research",
    items: [
      { href: "/gex/", label: "Gamma", hint: "Where market makers may be forced to hedge", keywords: "gex dealer" },
      { href: "/vol/", label: "Volatility", hint: "Implied vol, term structure, skew" },
      { href: "/rotation/", label: "Sector rotation", hint: "Where money is moving between sectors" },
      { href: "/chain/", label: "Option chain" },
      { href: "/oi/", label: "Open interest" },
      { href: "/strategy/", label: "Strategy builder" },
      { href: "/scalp/", label: "Scalping desk", hint: "Rule-based SPY, QQQ and SPX setup readiness", keywords: "scalp scalp setup gamma vwap" },
      { href: "/c/", label: "Contract" },
      { href: "/t/", label: "Live ticker" },
      { href: "/backtest/", label: "Backtest" },
      { href: "/forecast/", label: "Next session", hint: "Walk-forward lean from delayed daily bars", keywords: "forecast signal prediction" },
      { href: "/lab/", label: "Lab" },
    ],
  },
  {
    label: "Community",
    items: [
      { href: "/community/", label: "Community", hint: "Free Telegram alert channel" },
      { href: "/learn/", label: "Education", hint: "Flow, gamma and dark pools in plain English" },
    ],
  },
  { label: "Pricing", items: [{ href: "/plans/", label: "Plans and pricing", hint: `Free, or Pro with a ${TRIAL_DAYS}-day free trial` }, { href: "/account/", label: "Your account", hint: "Plan, billing, cancel" }] },
];

export const NAV_RIGHT: NavItem[] = [
  { href: "/about/", label: "About" },
  { href: "/about/methodology/", label: "Methodology" },
  { href: "/status/", label: "Status" },
  { href: "/search/", label: "Search" },
];

export const NAV_HREFS = [...new Set([...NAV_GROUPS.flatMap((group) => group.items.map((item) => item.href)), ...NAV_RIGHT.map((item) => item.href)].map((href) => href.split("?")[0]))];

/** Routes that are tools, not sections. A new page must be added to the nav or this list. */
export const UNLISTED_ROUTES = ["/popout/", "/offline/", "/ticker/[symbol]/", "/news/[year]/[month]/[slug]/", "/news/t/[ticker]/", "/news/type/[type]/", "/legal/terms/", "/legal/privacy/", "/legal/refunds/", "/legal/disclaimer/"];

export function routeFromPage(file: string): string {
  const cleaned = file.replace(/^src\/app/, "").replace(/\/page\.tsx$/, "") || "/";
  return cleaned.endsWith("/") ? cleaned : `${cleaned}/`;
}

export function fuzzyScore(query: string, text: string): number | null {
  const needle = query.trim().toLowerCase();
  const hay = text.toLowerCase();
  if (!needle) return 0;
  let score = 0;
  let cursor = 0;
  for (const char of needle) {
    const found = hay.indexOf(char, cursor);
    if (found < 0) return null;
    score += found === cursor ? 3 : 1;
    cursor = found + 1;
  }
  if (hay.startsWith(needle)) score += 5;
  return score;
}

export interface KeyEvent {
  key: string;
  at: number;
}

/** `g` then a letter within a second. Returns the route or null. */
export function matchShortcut(events: KeyEvent[], now: number): string | null {
  const recent = events.filter((event) => now - event.at <= 1000);
  if (recent.length < 2) return null;
  const [first, second] = recent.slice(-2);
  if (first.key !== "g" || now - first.at > 1000) return null;
  const routes: Record<string, string> = { c: "/command/", f: "/flow/", g: "/gex/", s: "/screener/", b: "/backtest/", p: "/portfolio/", a: "/alerts/", t: "/terminal/", n: "/news/", w: "/watchlist/", d: "/desk/", h: "/chart/" };
  return routes[second.key] ?? null;
}
