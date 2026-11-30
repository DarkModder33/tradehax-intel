"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { JOURNAL_KEY, journalStats, parseTrades, tradePnl, tradeReturn, type Trade } from "@/lib/trade-journal";
import { cn } from "@/lib/utils";
import { formatDigits } from "@/lib/format";

const money = (value: number | null) => (value == null ? "n/a" : `${value < 0 ? "−" : ""}$${Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 2 })}`);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

const EMPTY = { symbol: "", side: "long" as Trade["side"], kind: "stock" as Trade["kind"], qty: "", entry: "", exit: "", opened: "", closed: "", setup: "", notes: "" };

export function TradeJournal() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTrades(parseTrades(localStorage.getItem(JOURNAL_KEY)));
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const save = (next: Trade[]) => {
    setTrades(next);
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(next));
  };

  const stats = useMemo(() => journalStats(trades), [trades]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const qty = Number(form.qty);
    const entry = Number(form.entry);
    if (!form.symbol.trim() || !(qty > 0) || !(entry > 0)) return;
    const exit = form.exit === "" ? null : Number(form.exit);
    const trade: Trade = {
      id: editing ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      symbol: form.symbol.trim().toUpperCase().replace(/^\$/, ""),
      side: form.side,
      kind: form.kind,
      qty,
      entry,
      exit: exit != null && Number.isFinite(exit) ? exit : null,
      opened: form.opened || today(),
      closed: exit != null ? form.closed || today() : undefined,
      setup: form.setup.trim() || undefined,
      notes: form.notes.trim() || undefined,
    };
    save(editing ? trades.map((item) => (item.id === editing ? trade : item)) : [trade, ...trades]);
    setForm(EMPTY);
    setEditing(null);
  };

  const edit = (trade: Trade) => {
    setEditing(trade.id);
    setForm({ symbol: trade.symbol, side: trade.side, kind: trade.kind, qty: String(trade.qty), entry: String(trade.entry), exit: trade.exit == null ? "" : String(trade.exit), opened: trade.opened, closed: trade.closed ?? "", setup: trade.setup ?? "", notes: trade.notes ?? "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const exportFile = () => {
    const blob = new Blob([JSON.stringify(trades, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `tradehax-journal-${today()}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const incoming = parseTrades(await file.text());
    const byId = new Map([...trades, ...incoming].map((trade) => [trade.id, trade]));
    save([...byId.values()]);
  };

  const field = "h-10 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[16px] md:text-[14px] outline-none focus:border-gold/60";
  const set = (key: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: event.target.value });
  const max = Math.max(1, ...stats.equity.map((point) => Math.abs(point.value)));

  return (
    <div className="grid gap-5">
      <form onSubmit={submit} className="surface grid gap-3 p-3 md:p-4">
        <h2 className="section-title">{editing ? "Edit trade" : "Log a trade"}</h2>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <input className={field} placeholder="Ticker" value={form.symbol} onChange={set("symbol")} aria-label="Ticker" required />
          <select className={field} value={form.side} onChange={set("side")} aria-label="Side"><option value="long">Long</option><option value="short">Short</option></select>
          <select className={field} value={form.kind} onChange={set("kind")} aria-label="Instrument"><option value="stock">Shares</option><option value="call">Calls</option><option value="put">Puts</option></select>
          <input className={field} type="number" inputMode="decimal" min="0" step="any" placeholder={form.kind === "stock" ? "Shares" : "Contracts"} value={form.qty} onChange={set("qty")} aria-label="Quantity" required />
          <input className={field} type="number" inputMode="decimal" min="0" step="any" placeholder="Entry price" value={form.entry} onChange={set("entry")} aria-label="Entry price" required />
          <input className={field} type="number" inputMode="decimal" min="0" step="any" placeholder="Exit (blank = open)" value={form.exit} onChange={set("exit")} aria-label="Exit price" />
          <input className={field} type="date" value={form.opened} onChange={set("opened")} aria-label="Opened" />
          <input className={field} type="date" value={form.closed} onChange={set("closed")} aria-label="Closed" />
          <input className={cn(field, "col-span-2")} placeholder="Setup tag (e.g. Flow follow, Gamma flip)" value={form.setup} onChange={set("setup")} aria-label="Setup" />
        </div>
        <textarea className={cn(field, "h-20 py-2")} placeholder="Why you took it, what you saw in the flow, what you would do differently" value={form.notes} onChange={set("notes")} aria-label="Notes" />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary h-10 px-4 text-[14px]">{editing ? "Save changes" : "Add trade"}</button>
          {editing ? <button type="button" className="btn-ghost h-10 px-4 text-[14px]" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button> : null}
          <span className="ml-auto flex gap-2">
            <button type="button" className="btn-ghost h-10 gap-1.5 px-3 text-[13px]" onClick={exportFile} disabled={!trades.length}><Download className="size-4" />Export</button>
            <label className="btn-ghost h-10 cursor-pointer gap-1.5 px-3 text-[13px]"><Upload className="size-4" />Import<input type="file" accept="application/json" className="sr-only" onChange={(event) => importFile(event.target.files?.[0])} /></label>
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground">Saved only in this browser (localStorage). Nothing is sent to TradeHax. Export to back it up or move devices.</p>
      </form>

      {ready && stats.closed ? (
        <section className="grid gap-3">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
            {[
              ["Net P&L", money(stats.pnl), stats.pnl >= 0],
              ["Win rate", stats.winRate == null ? "n/a" : `${formatDigits((stats.winRate * 100), 0)}%`, null],
              ["Closed / open", `${stats.closed} / ${stats.open}`, null],
              ["Avg win", money(stats.avgWin), true],
              ["Avg loss", money(stats.avgLoss), false],
              ["Profit factor", stats.profitFactor == null ? "n/a" : formatDigits(stats.profitFactor, 2), null],
            ].map(([label, value, good]) => (
              <div key={label as string} className="surface px-3 py-2">
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className={cn("kpi-value text-[18px]", good === true && "text-bullish", good === false && "text-bearish")}>{value}</p>
              </div>
            ))}
          </div>
          <div className="surface p-3 md:p-4">
            <h3 className="mb-2 text-[13px] font-semibold">Equity curve (closed trades)</h3>
            <svg viewBox="0 0 400 100" preserveAspectRatio="none" className="h-24 w-full" role="img" aria-label="Cumulative P&L by closed trade">
              <line x1="0" x2="400" y1="50" y2="50" stroke="rgba(255,255,255,0.15)" />
              {stats.equity.map((point, index) => {
                const width = 400 / stats.equity.length;
                const height = (Math.abs(point.value) / max) * 48;
                return <rect key={`${point.date}${index}`} x={index * width + width * 0.15} width={width * 0.7} y={point.value >= 0 ? 50 - height : 50} height={Math.max(0.5, height)} fill={point.value >= 0 ? "#3ddc97" : "#ff6b5a"}><title>{`${point.date}: ${money(point.value)}`}</title></rect>;
              })}
            </svg>
          </div>
          {stats.bySetup.length > 1 || stats.bySetup[0]?.setup !== "Untagged" ? (
            <div className="surface p-3 md:p-4">
              <h3 className="mb-2 text-[13px] font-semibold">Review by setup</h3>
              <table className="w-full text-[12px]">
                <thead className="text-muted-foreground"><tr><th className="py-1 text-left font-medium">Setup</th><th className="py-1 text-right font-medium">Trades</th><th className="py-1 text-right font-medium">Win rate</th><th className="py-1 text-right font-medium">P&L</th></tr></thead>
                <tbody className="font-mono">
                  {stats.bySetup.map((row) => (
                    <tr key={row.setup} className="border-t border-white/[0.05]"><td className="py-1 font-sans">{row.setup}</td><td className="py-1 text-right">{row.trades}</td><td className="py-1 text-right">{formatDigits((row.winRate * 100), 0)}%</td><td className={cn("py-1 text-right", row.pnl >= 0 ? "text-bullish" : "text-bearish")}>{money(row.pnl)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ) : null}

      <section>
        <h2 className="section-title mb-2">Trades</h2>
        {!ready ? null : trades.length ? (
          <ul className="grid gap-2">
            {trades.map((trade) => {
              const pnl = tradePnl(trade);
              const ret = tradeReturn(trade);
              return (
                <li key={trade.id} className="surface flex flex-wrap items-start justify-between gap-2 px-3 py-2.5">
                  <button type="button" className="min-w-0 text-left" onClick={() => edit(trade)}>
                    <p className="font-mono text-[13px] font-semibold">{trade.symbol} <span className="font-sans text-[12px] font-normal text-muted-foreground">{trade.side} {trade.qty} {trade.kind === "stock" ? "sh" : `${trade.kind}${trade.qty === 1 ? "" : "s"}`} @ {trade.entry}{trade.exit != null ? ` → ${trade.exit}` : " · open"}</span></p>
                    <p className="text-[11px] text-muted-foreground">{trade.opened}{trade.closed ? ` → ${trade.closed}` : ""}{trade.setup ? ` · ${trade.setup}` : ""}</p>
                    {trade.notes ? <p className="mt-1 text-[12px] text-foreground/80">{trade.notes}</p> : null}
                  </button>
                  <div className="flex items-center gap-3">
                    {pnl != null ? <span className={cn("font-mono text-[13px] font-semibold", pnl >= 0 ? "text-bullish" : "text-bearish")}>{money(pnl)}{ret != null ? ` (${formatDigits((ret * 100), 1)}%)` : ""}</span> : <span className="pill">Open</span>}
                    <button type="button" aria-label={`Delete ${trade.symbol} trade`} className="text-muted-foreground hover:text-bearish" onClick={() => window.confirm("Delete this trade?") && save(trades.filter((item) => item.id !== trade.id))}><Trash2 className="size-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-[13px] text-muted-foreground">No trades yet. Log one above. Tag a setup to see which ones actually pay.</p>}
      </section>
    </div>
  );
}
