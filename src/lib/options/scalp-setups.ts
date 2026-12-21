export type ScalpFeed =
  | "options-chain"
  | "live-quote"
  | "intraday-bars"
  | "vwap"
  | "option-nbbo"
  | "opra-flow"
  | "order-flow"
  | "calendar"
  | "live-iv";

export interface ScalpSetupDefinition {
  id: number;
  name: string;
  family: "Mean reversion" | "Breakout" | "Trend" | "Volatility" | "Flow" | "Event";
  gamma: "positive" | "negative" | "any";
  maxMinutesToClose?: number;
  feeds: ScalpFeed[];
  entry: string;
  structure: string;
  exit: string;
}

export const SCALP_SETUPS: ScalpSetupDefinition[] = [
  {
    id: 1,
    name: "Positive-gamma wall mean reversion",
    family: "Mean reversion",
    gamma: "positive",
    feeds: ["options-chain", "live-quote", "intraday-bars", "order-flow"],
    entry: "Positive net GEX; reject a put/call wall within 0.1–0.2% on weakening volume or delta.",
    structure: "Defined-risk credit spread or ATM directional scalp; verify spread and risk before entry.",
    exit: "Midpoint target; stop on a 5-minute close >0.3% beyond the wall or a gamma-regime flip.",
  },
  {
    id: 2,
    name: "Negative-gamma flip breakout",
    family: "Breakout",
    gamma: "negative",
    maxMinutesToClose: 45,
    feeds: ["options-chain", "live-quote", "intraday-bars", "option-nbbo", "order-flow"],
    entry: "Negative net GEX; confirm a 1/5-minute close through gamma flip with expanding volume.",
    structure: "Long ATM single leg (0.45–0.55 delta) or defined-risk debit spread.",
    exit: "Stop on reclaim of gamma flip; trail toward the next wall or exit when pressure fades.",
  },
  {
    id: 3,
    name: "Opening-range breakout and retest",
    family: "Breakout",
    gamma: "any",
    maxMinutesToClose: 45,
    feeds: ["live-quote", "intraday-bars", "vwap", "option-nbbo"],
    entry: "Break and retest of the 9:30–9:45 ET range; RVOL >1.5x and price holds the trend side of VWAP.",
    structure: "0DTE/1DTE ATM option only when bid-ask is ≤5% of mid.",
    exit: "Target 1–1.5× range width or +20–30% premium; stop on a close back inside range.",
  },
  {
    id: 4,
    name: "VWAP pullback / rejection in trend",
    family: "Trend",
    gamma: "any",
    maxMinutesToClose: 45,
    feeds: ["live-quote", "intraday-bars", "vwap", "order-flow", "option-nbbo"],
    entry: "Trend holds VWAP and 9/21 EMA; rejection within 0.05–0.1% of VWAP with volume pickup.",
    structure: "Single ATM/near-ITM option with high delta and acceptable spread.",
    exit: "Prior intraday extreme or 1.5–2σ band; stop on a decisive close across VWAP.",
  },
  {
    id: 5,
    name: "Dealer pin / magnet butterfly",
    family: "Mean reversion",
    gamma: "positive",
    feeds: ["options-chain", "live-quote", "intraday-bars", "live-iv"],
    entry: "Positive GEX and high-gamma/OI magnet; calm drift toward the strike with >30 minutes left.",
    structure: "Defined-risk, narrow 0DTE butterfly centered on the measured magnet.",
    exit: "Take 50–70% of max profit near magnet; exit immediately on a wall break.",
  },
  {
    id: 6,
    name: "Opening sweep / unusual option flow",
    family: "Flow",
    gamma: "any",
    feeds: ["opra-flow", "option-nbbo", "live-quote", "intraday-bars"],
    entry: "At least 3 ask-side sweeps on same strike/side in 60s plus underlying micro-level break.",
    structure: "Follow with ATM / ~0.40-delta contract; avoid far-OTM contracts.",
    exit: "2–5 minute time stop; take 15–25% into momentum.",
  },
  {
    id: 7,
    name: "Failed breakdown / liquidity sweep",
    family: "Mean reversion",
    gamma: "any",
    feeds: ["live-quote", "intraday-bars", "order-flow"],
    entry: "Sweep PDL/PML/PDH/PMH on volume, then reclaim into prior range within 1–3 minutes.",
    structure: "Counter-trend ATM option only after the reclaim is confirmed.",
    exit: "Target VWAP or range midpoint; stop 1–2 ticks past sweep extreme.",
  },
  {
    id: 8,
    name: "Bollinger squeeze expansion",
    family: "Volatility",
    gamma: "any",
    feeds: ["live-quote", "intraday-bars", "live-iv"],
    entry: "BB(20,2) inside Keltner ≥10 bars, then high-volume band break with ATM IV rising.",
    structure: "Long ATM call/put or defined-risk narrow debit spread.",
    exit: "Trail 9 EMA; exit on close back inside opposite/middle band or 8-minute timeout.",
  },
  {
    id: 9,
    name: "Expected-move extreme credit fade",
    family: "Mean reversion",
    gamma: "positive",
    feeds: ["options-chain", "live-quote", "intraday-bars", "live-iv", "order-flow"],
    entry: "Positive GEX; tag live expected-move boundary with exhaustion wick or volume divergence.",
    structure: "Defined-risk $1–$3 vertical; short strike at/outside corresponding wall.",
    exit: "Take 35–50% of credit; stop at 100–150% of credit loss.",
  },
  {
    id: 10,
    name: "Post-news volatility crush",
    family: "Event",
    gamma: "positive",
    feeds: ["calendar", "live-iv", "live-quote", "intraday-bars", "option-nbbo"],
    entry: "3–5 minutes post-event after spreads normalize, IV falls from peak and an inside range forms.",
    structure: "Defined-risk iron condor, butterfly, or credit spread against failed spike.",
    exit: "Take 30–50% profit; abort on a break of the post-news 5-minute range.",
  },
];

export const SCALP_FEED_LABELS: Record<ScalpFeed, string> = {
  "options-chain": "Options chain / estimated GEX",
  "live-quote": "Fresh underlying quote",
  "intraday-bars": "Real-time 1-minute bars",
  vwap: "VWAP / opening range / EMA",
  "option-nbbo": "Real-time option NBBO",
  "opra-flow": "Real-time OPRA sweep classification",
  "order-flow": "Real-time underlying volume / delta",
  calendar: "Scheduled-event timestamps",
  "live-iv": "Live ATM IV and expected move",
};

export interface ScalpContext {
  symbol: string;
  marketOpen: boolean;
  minutesToClose: number | null;
  positiveGamma: boolean | null;
  feeds: Partial<Record<ScalpFeed, boolean>>;
}

export interface ScalpEvaluation {
  setup: ScalpSetupDefinition;
  status: "BLOCKED" | "WAITING FOR DATA" | "ENTRY UNCONFIRMED";
  readyFeeds: number;
  totalFeeds: number;
  reasons: string[];
}

export function evaluateScalpSetups(context: ScalpContext): ScalpEvaluation[] {
  return SCALP_SETUPS.map((setup) => {
    const reasons: string[] = [];
    if (!["SPY", "QQQ", "SPX"].includes(context.symbol.toUpperCase())) reasons.push("Underlying is outside the configured liquid universe (SPY, QQQ, SPX).");
    if (!context.marketOpen) reasons.push("Regular US equity session is closed.");
    if (setup.maxMinutesToClose != null && context.minutesToClose != null && context.minutesToClose <= setup.maxMinutesToClose) {
      reasons.push(`Directional entry gate: ${setup.maxMinutesToClose} minutes or less remain; explosive-momentum exception is not measured.`);
    }
    if (setup.gamma !== "any" && context.positiveGamma == null) reasons.push("Gamma regime is unavailable.");
    else if (setup.gamma === "positive" && context.positiveGamma === false) reasons.push("Blocked: short-premium/positive-gamma setup while estimated net GEX is negative.");
    else if (setup.gamma === "negative" && context.positiveGamma === true) reasons.push("Blocked: breakout setup while estimated net GEX is positive.");

    const readyFeeds = setup.feeds.filter((feed) => context.feeds[feed] === true).length;
    for (const feed of setup.feeds) {
      if (context.feeds[feed] !== true) reasons.push(`Missing: ${SCALP_FEED_LABELS[feed]}.`);
    }

    const regimeBlocked = reasons.some((reason) =>
      reason.startsWith("Blocked:") || reason.startsWith("Gamma regime is unavailable."),
    );
    const universalBlocked = reasons.some((reason) =>
      reason.startsWith("Underlying is outside") ||
      reason.startsWith("Regular US equity session is closed.") ||
      reason.startsWith("Directional entry gate:"),
    );
    const missingData = readyFeeds < setup.feeds.length;
    return {
      setup,
      status: regimeBlocked || universalBlocked ? "BLOCKED" : missingData ? "WAITING FOR DATA" : "ENTRY UNCONFIRMED",
      readyFeeds,
      totalFeeds: setup.feeds.length,
      reasons,
    };
  });
}
