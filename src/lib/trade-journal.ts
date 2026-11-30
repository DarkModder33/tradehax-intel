/** Trade journal kept in this browser only. Pure helpers, unit tested. */
export interface Trade {
  id: string;
  opened: string;
  closed?: string;
  symbol: string;
  side: "long" | "short";
  kind: "stock" | "call" | "put";
  qty: number;
  entry: number;
  exit?: number | null;
  setup?: string;
  notes?: string;
}

export const JOURNAL_KEY = "tradehax.trade-journal";

export function multiplier(trade: Pick<Trade, "kind">): number {
  return trade.kind === "stock" ? 1 : 100;
}

export function tradePnl(trade: Trade): number | null {
  if (trade.exit == null || !Number.isFinite(trade.exit)) return null;
  const sign = trade.side === "long" ? 1 : -1;
  return Math.round(sign * (trade.exit - trade.entry) * trade.qty * multiplier(trade) * 100) / 100;
}

export function tradeReturn(trade: Trade): number | null {
  const pnl = tradePnl(trade);
  const cost = trade.entry * trade.qty * multiplier(trade);
  return pnl == null || !cost ? null : pnl / cost;
}

export interface JournalStats {
  total: number;
  open: number;
  closed: number;
  wins: number;
  losses: number;
  winRate: number | null;
  pnl: number;
  avgWin: number | null;
  avgLoss: number | null;
  profitFactor: number | null;
  expectancy: number | null;
  bySetup: { setup: string; trades: number; pnl: number; winRate: number }[];
  equity: { date: string; value: number }[];
}

export function journalStats(trades: Trade[]): JournalStats {
  const closed = trades.filter((trade) => tradePnl(trade) != null).sort((a, b) => (a.closed ?? a.opened).localeCompare(b.closed ?? b.opened));
  const pnls = closed.map((trade) => tradePnl(trade) as number);
  const wins = pnls.filter((value) => value > 0);
  const losses = pnls.filter((value) => value < 0);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const grossWin = sum(wins);
  const grossLoss = Math.abs(sum(losses));
  const setups = new Map<string, number[]>();
  closed.forEach((trade, index) => {
    const key = trade.setup?.trim() || "Untagged";
    setups.set(key, [...(setups.get(key) ?? []), pnls[index]]);
  });
  let running = 0;
  return {
    total: trades.length,
    open: trades.length - closed.length,
    closed: closed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: closed.length ? wins.length / closed.length : null,
    pnl: Math.round(sum(pnls) * 100) / 100,
    avgWin: wins.length ? grossWin / wins.length : null,
    avgLoss: losses.length ? -grossLoss / losses.length : null,
    profitFactor: grossLoss ? grossWin / grossLoss : null,
    expectancy: closed.length ? sum(pnls) / closed.length : null,
    bySetup: [...setups].map(([setup, values]) => ({ setup, trades: values.length, pnl: Math.round(sum(values) * 100) / 100, winRate: values.filter((value) => value > 0).length / values.length })).sort((a, b) => b.pnl - a.pnl),
    equity: closed.map((trade, index) => ({ date: trade.closed ?? trade.opened, value: Math.round((running += pnls[index]) * 100) / 100 })),
  };
}

export function parseTrades(raw: string | null): Trade[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Trade => {
      const trade = item as Trade;
      return typeof trade?.id === "string" && typeof trade.symbol === "string" && Number.isFinite(trade.entry) && Number.isFinite(trade.qty) && (trade.side === "long" || trade.side === "short");
    });
  } catch {
    return [];
  }
}
