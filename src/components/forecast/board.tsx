"use client";

import { useEffect, useState } from "react";
import { formatDigits, formatPrice, formatSignedPercent } from "@/lib/format";

const NAMES = ["SPY", "QQQ", "DIA", "IWM", "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "JPM", "XOM", "GLD", "TLT", "UVXY"] as const;
const ENDPOINT = "https://tradehax-signal.mike-flaherty.workers.dev/v1/desk";

type Point = { date: string; close: number };
type Cone = { date: string; mid: number; lo: number; hi: number };
type Desk = {
  ok: boolean;
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  asof: string;
  call: "up" | "down" | "flat";
  forecastPct: number;
  probUp: number;
  beta: number;
  r2: number;
  volDaily: number;
  rsi: number;
  weights: Record<string, number>;
  record: { calls: number; hits: number; misses: number; flats: number; hitRate: number | null; maeBps: number };
  history: Point[];
  cone: Cone[];
  disclaimer: string;
  error?: string;
};

function Chart({ history, cone }: { history: Point[]; cone: Cone[] }) {
  const xs = history.map((p) => p.close);
  const ys = [...xs, ...cone.flatMap((c) => [c.lo, c.hi])];
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pad = Math.max((hi - lo) * 0.08, hi * 0.01);
  const min = lo - pad;
  const max = hi + pad;
  const w = 640;
  const h = 220;
  const n = history.length + cone.length;
  const X = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * w);
  const Y = (v: number) => h - ((v - min) / (max - min)) * h;
  const line = history.map((p, i) => `${formatDigits(X(i), 1)},${formatDigits(Y(p.close), 1)}`).join(" ");
  const mid = cone.map((c, i) => `${formatDigits(X(history.length - 1 + i + 1), 1)},${formatDigits(Y(c.mid), 1)}`).join(" ");
  const band = [
    ...cone.map((c, i) => `${formatDigits(X(history.length + i), 1)},${formatDigits(Y(c.hi), 1)}`),
    ...cone.map((c, i) => `${formatDigits(X(history.length + cone.length - 1 - i), 1)},${formatDigits(Y(c.lo), 1)}`),
  ].join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-56 w-full" role="img" aria-label="Recent closes and an 80 percent noise cone">
      <polygon points={band} fill="rgba(230,184,74,0.16)" />
      <polyline points={line} fill="none" stroke="#E6B84A" strokeWidth="2" />
      <polyline points={mid} fill="none" stroke="#E6B84A" strokeWidth="1.5" strokeDasharray="4 4" />
    </svg>
  );
}

export function ForecastBoard() {
  const [symbol, setSymbol] = useState("NVDA");
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(true);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${ENDPOINT}?symbol=${symbol}`, { signal: ctrl.signal })
      .then(async (res) => {
        const body = (await res.json()) as Desk;
        if (!res.ok || body.ok === false) throw new Error(body.error || "The desk did not answer");
        setDesk(body);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message || "The desk did not answer");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setPending(false);
      });
    return () => ctrl.abort();
  }, [symbol]);

  const up = (desk?.changePct ?? 0) >= 0;
  const call = desk?.call ?? "flat";

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-1.5">
        {NAMES.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              if (name === symbol) return;
              setSymbol(name);
              setPending(true);
              setError("");
            }}
            className={name === symbol ? "rounded-full bg-[#E6B84A] px-3 py-1 text-[12px] font-semibold text-[#1c1508]" : "rounded-full border border-white/10 px-3 py-1 text-[12px] text-foreground/80 hover:border-white/30"}
          >
            {name}
          </button>
        ))}
      </div>

      {error ? <p className="text-[13px] text-[#FF6B5A]">{error}</p> : null}

      <section className="grid gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:grid-cols-[16rem_minmax(0,1fr)] md:p-5">
        <div>
          <p className="text-[12px] tracking-wide text-muted-foreground uppercase">{desk?.name || symbol}</p>
          <p className="mt-1 text-[32px] font-semibold tracking-tight">{desk ? formatPrice(desk.price) : pending ? "…" : "—"}</p>
          <p className={up ? "text-[14px] text-[#3DDC97]" : "text-[14px] text-[#FF6B5A]"}>
            {desk ? `${formatSignedPercent(desk.changePct, 2, true)} today` : "Delayed tape"}
          </p>
          <p className="mt-4 text-[12px] text-muted-foreground">Next session</p>
          <p className={call === "up" ? "text-[22px] font-semibold text-[#3DDC97]" : call === "down" ? "text-[22px] font-semibold text-[#FF6B5A]" : "text-[22px] font-semibold text-foreground"}>
            {desk ? call : "…"}
            {desk ? <span className="ml-2 text-[16px] font-medium text-foreground">{formatSignedPercent(desk.forecastPct, 2, true)}</span> : null}
          </p>
          <p className="mt-1 text-[12px] text-muted-foreground">{desk ? `P(up) ${formatDigits(desk.probUp * 100, 0)}% · as of ${desk.asof}` : "Loading the replay"}</p>
        </div>
        <div className="min-w-0">
          {desk ? <Chart history={desk.history} cone={desk.cone} /> : <div className="h-56 animate-pulse rounded-xl bg-white/[0.04]" />}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Beta", desk ? formatDigits(desk.beta, 2) : "—"],
          ["R²", desk ? formatDigits(desk.r2, 2) : "—"],
          ["Daily vol", desk ? `${formatDigits(desk.volDaily * 100, 2)}%` : "—"],
          ["RSI", desk ? formatDigits(desk.rsi, 0) : "—"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/10 px-3 py-2">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</p>
            <p className="mt-1 text-[18px] font-medium">{value}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-white/10 p-4">
          <p className="text-[12px] tracking-wide text-muted-foreground uppercase">Weights after the replay</p>
          <ul className="mt-3 grid gap-2">
            {Object.entries(desk?.weights || { momentum: 0.25, reversion: 0.25, factor: 0.25, residual: 0.25 }).map(([key, weight]) => (
              <li key={key} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-[13px]">
                <span className="capitalize text-foreground/80">{key}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full bg-[#E6B84A]" style={{ width: `${Math.round(weight * 100)}%` }} />
                </span>
                <span className="text-right tabular-nums">{formatDigits(weight * 100, 1)}%</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-white/10 p-4">
          <p className="text-[12px] tracking-wide text-muted-foreground uppercase">Replay on this name</p>
          <p className="mt-2 text-[28px] font-semibold">{desk?.record.hitRate == null ? "—" : `${formatDigits(desk.record.hitRate * 100, 0)}%`}</p>
          <p className="text-[13px] text-muted-foreground">
            {desk ? `${desk.record.hits} hit · ${desk.record.misses} miss · ${desk.record.flats} flat · MAE ${formatDigits(desk.record.maeBps, 0)} bps` : "Scored only when the lean and the next bar both leave flat."}
          </p>
          <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">{desk?.disclaimer}</p>
        </div>
      </section>
    </div>
  );
}
