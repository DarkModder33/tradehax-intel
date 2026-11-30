"use client";

import { useEffect, useMemo, useState } from "react";
import { workerConnected, workerUrl } from "@/lib/live/worker";
import { cn } from "@/lib/utils";
import { formatDigits } from "@/lib/format";

interface Bar {
  time: number;
  close: number;
  volume?: number;
}

const RANGES = [
  { key: "1M", days: 22 },
  { key: "3M", days: 66 },
  { key: "6M", days: 130 },
  { key: "1Y", days: 252 },
] as const;

/** Daily closes from the worker (Alpaca SIP, about 15 minutes delayed), drawn as SVG. */
export function PriceChart({ symbol }: { symbol: string }) {
  const [bars, setBars] = useState<Bar[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("3M");
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!workerConnected()) return;
    let stop = false;
    const query = symbol === "BRKB" ? "BRK.B" : symbol;
    fetch(`${workerUrl()}/v1/bars/${encodeURIComponent(query)}?tf=1Day&limit=260`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((body: { bars?: Bar[] }) => !stop && setBars((body.bars ?? []).filter((bar) => bar.close > 0)))
      .catch(() => !stop && setFailed(true));
    return () => {
      stop = true;
    };
  }, [symbol]);

  const view = useMemo(() => {
    const days = RANGES.find((item) => item.key === range)!.days;
    return (bars ?? []).slice(-days);
  }, [bars, range]);

  const W = 720;
  const H = 260;
  const P = { l: 8, r: 52, t: 12, b: 22 };
  const closes = view.map((bar) => bar.close);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || 1;
  const x = (index: number) => P.l + (index / Math.max(1, view.length - 1)) * (W - P.l - P.r);
  const y = (value: number) => P.t + (1 - (value - min) / span) * (H - P.t - P.b);
  const up = closes.length > 1 && closes.at(-1)! >= closes[0];
  const color = up ? "#3ddc97" : "#ff6b5a";
  const path = closes.map((value, index) => `${index ? "L" : "M"}${formatDigits(x(index), 1)} ${formatDigits(y(value), 1)}`).join(" ");
  const point = hover != null ? view[hover] : view.at(-1);
  const change = closes.length > 1 ? (closes.at(-1)! / closes[0] - 1) * 100 : null;
  const fmtDay = (time: number) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "2-digit" }).format(new Date(time));

  return (
    <section className="surface p-3 md:p-4" aria-label={`${symbol} price chart`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono text-[13px] tabular-nums">
          {point ? (
            <>
              <span className="text-muted-foreground">{fmtDay(point.time)}</span> <span className="ml-1 font-semibold">{formatDigits(point.close, 2)}</span>
              {change != null && hover == null ? <span className={cn("ml-2", up ? "text-bullish" : "text-bearish")}>{change >= 0 ? "+" : ""}{formatDigits(change, 1)}% over {range}</span> : null}
            </>
          ) : <span className="text-muted-foreground">Daily closes</span>}
        </div>
        <div className="flex gap-1">
          {RANGES.map((item) => (
            <button key={item.key} type="button" className={cn("chip h-7", range === item.key && "chip-active")} onClick={() => setRange(item.key)} aria-pressed={range === item.key}>{item.key}</button>
          ))}
        </div>
      </div>
      {view.length > 1 ? (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none"
          role="img"
          aria-label={`${symbol} daily closes, ${range}`}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio = ((event.clientX - rect.left) / rect.width) * W;
            setHover(Math.max(0, Math.min(view.length - 1, Math.round(((ratio - P.l) / (W - P.l - P.r)) * (view.length - 1)))));
          }}
          onPointerLeave={() => setHover(null)}
        >
          {[min, (min + max) / 2, max].map((tick) => (
            <g key={tick}>
              <line x1={P.l} x2={W - P.r} y1={y(tick)} y2={y(tick)} stroke="rgba(255,255,255,0.06)" />
              <text x={W - P.r + 6} y={y(tick) + 4} fontSize="11" fill="#8b93a1">{formatDigits(tick, tick >= 100 ? 0 : 2)}</text>
            </g>
          ))}
          <path d={`${path} L${x(view.length - 1)} ${H - P.b} L${x(0)} ${H - P.b} Z`} fill={color} fillOpacity="0.09" />
          <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
          {hover != null ? (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="rgba(255,255,255,0.25)" />
              <circle cx={x(hover)} cy={y(view[hover].close)} r="4" fill={color} />
            </g>
          ) : null}
          <text x={P.l} y={H - 6} fontSize="11" fill="#8b93a1">{fmtDay(view[0].time)}</text>
          <text x={W - P.r} y={H - 6} textAnchor="end" fontSize="11" fill="#8b93a1">{fmtDay(view.at(-1)!.time)}</text>
        </svg>
      ) : (
        <div className="flex h-48 items-center justify-center text-[12px] text-muted-foreground">{failed || !workerConnected() ? "The price feed is offline. Levels below come from the last data run." : "Loading daily closes…"}</div>
      )}
      <p className="mt-1 text-[11px] text-muted-foreground">Alpaca SIP daily bars via the TradeHax worker, about 15 minutes delayed.</p>
    </section>
  );
}
