"use client";
import { formatDigits } from "@/lib/format";

import { useEffect, useMemo, useState } from "react";
import { DataBadge } from "@/components/data-badge";
import { PanelState } from "@/components/panel-state";
import { SymbolForm } from "@/components/options/symbol-form";
import { useOptionSymbol } from "@/components/options/use-chain";
import { fetchChainSummary } from "@/lib/options/load-summary";
import { summarizeChain } from "@/lib/options/summary";
import { fetchChain } from "@/lib/sources/cboe";
import { GexHeatmap } from "@/components/options/gex-heatmap";
import { simulate } from "@/lib/options/hedge-sim";
import type { ChainSummary } from "@/lib/options/summary";
import { cn } from "@/lib/utils";
import { ProGate } from "@/components/account/pro-gate";

function money(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1e9) return `${sign}$${formatDigits(abs / 1e9, 2)}B`;
  if (abs >= 1e6) return `${sign}$${formatDigits(abs / 1e6, 1)}M`;
  if (abs >= 1e3) return `${sign}$${formatDigits(abs / 1e3, 0)}K`;
  return `${sign}$${formatDigits(abs, 0)}`;
}

export function GexBoard({ initial, compact = false, fixed = false }: { initial?: string; compact?: boolean; fixed?: boolean }) {
  const [symbol, setSymbol] = useOptionSymbol(initial, compact || fixed);
  return <GexPanels key={symbol} symbol={symbol} setSymbol={setSymbol} compact={compact} fixed={fixed} />;
}
function GexPanels({ symbol, setSymbol, compact, fixed }: { symbol: string; setSymbol: (symbol: string) => void; compact: boolean; fixed: boolean }) {
  const [summary, setSummary] = useState<ChainSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stopped = false;
    const load = (showLoading: boolean) => {
      if (showLoading) setLoading(true);
      fetchChainSummary(symbol)
        .then((next) => {
          if (stopped) return;
          setSummary(next);
          setError(null);
        })
        .catch((err: unknown) => {
          if (stopped) return;
          setSummary(null);
          setError(err instanceof Error ? err.message : "The gamma book did not load.");
        })
        .finally(() => {
          if (!stopped) setLoading(false);
        });
    };
    load(true);
    // SPX near-true-GEX cadence: recompute walls/flip every 5 minutes while the tab is open.
    // Source is still the delayed chain (not OPRA), but levels refresh at UW-Max style cadence.
    const root = symbol.trim().toUpperCase();
    const intervalMs = root === "_SPX" || root === "SPX" || root === "SPY" ? 5 * 60_000 : 15 * 60_000;
    const poll = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      load(false);
    }, intervalMs);
    return () => {
      stopped = true;
      window.clearInterval(poll);
    };
  }, [symbol]);

  return (
    <div className="flex flex-col gap-4">
      {compact || fixed ? null : <SymbolForm symbol={symbol} onSubmit={setSymbol} />}
      {loading && !summary ? <PanelState kind="loading" detail="Reading the delayed chain." /> : null}
      {error ? <PanelState kind="error" detail={error} /> : null}
      {summary ? (
        <>
          <DataBadge source={summary.source} asOf={summary.asOf} delay={summary.delay} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Level label="Net gamma per 1% move" value={money(summary.levels.netGex)} hint={summary.levels.netGex >= 0 ? "Dealers long gamma: hedging tends to dampen moves" : "Dealers short gamma: hedging can amplify moves"} tone={summary.levels.netGex >= 0 ? "bull" : "bear"} />
            <Level label="Gamma flip" value={summary.levels.flip == null ? "n/a" : formatDigits(summary.levels.flip, 2)} hint="Where net dealer gamma changes sign" />
            <Level label="Call wall (resistance)" value={summary.levels.callWall?.toString() ?? "n/a"} hint="Largest call gamma above spot" />
            <Level label="Put wall (support)" value={summary.levels.putWall?.toString() ?? "n/a"} hint="Largest put gamma below spot" />
          </div>
          <GammaLadder summary={summary} />
          <StrikeBars summary={summary} />
          <ProGate feature="gamma-simulator">
            <div className="grid gap-4">
              <HedgeSimulator summary={summary} />
              {compact ? null : (
                <section className="surface p-3 md:p-4">
                  <h2 className="section-title mb-1">Gamma heatmap: strike by expiry</h2>
                  <p className="mb-2 text-xs text-muted-foreground">Where dealer gamma sits across the next expiries, within 5% of spot. The outlined row is spot.</p>
                  <GexHeatmap cells={summary.heatmap ?? []} spot={summary.spot} flip={summary.levels.flip} callWall={summary.levels.callWall} putWall={summary.levels.putWall} />
                </section>
              )}
            </div>
          </ProGate>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Convention: dealers are assumed long the calls and short the puts customers trade (the usual open-interest convention). Real positioning is not public, so treat these as estimates. <a className="underline hover:text-foreground" href="/about/methodology/#gamma">Methodology</a>
          </p>
        </>
      ) : null}
    </div>
  );
}

function Level({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "bull" | "bear" }) {
  return (
    <div className="surface px-3 py-2.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn("kpi-value text-[20px] md:text-[22px]", tone === "bull" && "text-bullish", tone === "bear" && "text-bearish")}>{value}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>
    </div>
  );
}

/** Horizontal price axis: put wall, flip, spot, call wall, and the expected move band. */
function GammaLadder({ summary }: { summary: ChainSummary }) {
  const { spot, levels, expectedMove } = summary;
  const marks = [
    { key: "put", label: "Put wall", value: levels.putWall, color: "#ff6b5a" },
    { key: "flip", label: "Flip", value: levels.flip, color: "#e6b84a" },
    { key: "spot", label: "Spot", value: spot, color: "#f5f7fa" },
    { key: "call", label: "Call wall", value: levels.callWall, color: "#3ddc97" },
  ].filter((mark): mark is { key: string; label: string; value: number; color: string } => typeof mark.value === "number" && mark.value > 0);
  const values = [...marks.map((mark) => mark.value), expectedMove?.low, expectedMove?.high].filter((value): value is number => typeof value === "number" && value > 0);
  const low = Math.min(...values) * 0.995;
  const high = Math.max(...values) * 1.005;
  const pos = (value: number) => ((value - low) / (high - low || 1)) * 100;
  const flip = levels.flip;
  return (
    <section className="surface p-3 md:p-4" aria-label="Gamma levels on a price axis">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Gamma flip map</h2>
        <p className="text-[12px] text-muted-foreground">
          {flip == null ? "No flip inside the chain range." : spot >= flip ? `Spot is ${formatDigits(((spot - flip) / spot) * 100, 1)}% above the flip: long-gamma zone, moves tend to be absorbed.` : `Spot is ${formatDigits(((flip - spot) / spot) * 100, 1)}% below the flip: short-gamma zone, moves can accelerate.`}
        </p>
      </div>
      <div className="relative mx-8 mb-16 mt-8 h-3 rounded-full" style={{ background: flip == null ? "rgba(255,255,255,0.08)" : `linear-gradient(90deg, rgba(255,107,90,0.45) 0%, rgba(255,107,90,0.45) ${pos(flip)}%, rgba(61,220,151,0.45) ${pos(flip)}%, rgba(61,220,151,0.45) 100%)` }}>
        {expectedMove ? (
          <div className="absolute -top-2 h-7 rounded-md border border-dashed border-white/30" style={{ left: `${pos(expectedMove.low)}%`, width: `${pos(expectedMove.high) - pos(expectedMove.low)}%` }} title="Expected move to the nearest expiry" />
        ) : null}
        {marks.map((mark) => (
          <div key={mark.key} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos(mark.value)}%` }}>
            <div className="h-6 w-[3px] rounded" style={{ background: mark.color }} />
            <div className={cn("absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center font-mono text-[10.5px]", mark.key === "spot" ? "-top-6" : mark.key === "flip" ? "top-7" : "top-[2.9rem]")} style={{ color: mark.color }}>
              {mark.label} {formatDigits(mark.value, mark.value >= 100 ? 0 : 2)}
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">Red side: dealers short gamma. Green side: dealers long gamma.{expectedMove ? ` Dashed box: expected move ${formatDigits(expectedMove.low, 2)}–${formatDigits(expectedMove.high, 2)}.` : ""}</p>
    </section>
  );
}

function StrikeBars({ summary }: { summary: ChainSummary }) {
  const [mode, setMode] = useState<"net" | "calls" | "puts" | "both">("net");
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const allRows = [...(summary.near ?? [])].sort((a, b) => b.strike - a.strike);
  const nearest = new Set([...allRows].sort((a, b) => Math.abs(a.strike - summary.spot) - Math.abs(b.strike - summary.spot)).slice(0, 21).map((row) => row.strike));
  const rows = all ? allRows : allRows.filter((row) => nearest.has(row.strike) || row.strike === summary.levels.callWall || row.strike === summary.levels.putWall);
  const span = Math.max(1, ...rows.map((row) => (mode === "net" ? Math.abs(row.netGex) : Math.max(row.callGex, row.putGex))));
  const pickedRow = rows.find((row) => row.strike === picked);
  const spotIndex = rows.findIndex((row) => row.strike <= summary.spot);
  return (
    <section className="surface p-3 md:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">Gamma by strike</h2>
        <div className="flex gap-1" role="group" aria-label="Bars to show">
          {(["net", "calls", "puts", "both"] as const).map((key) => (
            <button key={key} type="button" className={cn("chip h-7 capitalize", mode === key && "chip-active")} aria-pressed={mode === key} onClick={() => setMode(key)}>{key}</button>
          ))}
        </div>
      </div>
      <div className="mb-2 min-h-[2.25rem] rounded-lg bg-white/[0.03] px-3 py-1.5 font-mono text-[12px]">
        {pickedRow ? (
          <>Strike {pickedRow.strike}: calls {money(pickedRow.callGex)} · puts {money(pickedRow.putGex)} · net <span className={pickedRow.netGex >= 0 ? "text-bullish" : "text-bearish"}>{money(pickedRow.netGex)}</span></>
        ) : <span className="text-muted-foreground">Tap or hover a strike for its numbers.</span>}
      </div>
      <div className="flex flex-col">
        {rows.map((row, index) => {
          const isSpot = index === spotIndex;
          const wall = row.strike === summary.levels.callWall ? "call wall" : row.strike === summary.levels.putWall ? "put wall" : null;
          return (
            <button
              key={row.strike}
              type="button"
              onMouseEnter={() => setPicked(row.strike)}
              onFocus={() => setPicked(row.strike)}
              onClick={() => setPicked(row.strike)}
              className={cn("grid grid-cols-[4.5rem_1fr] items-center gap-2 rounded px-1 py-[3px] text-left text-xs hover:bg-white/[0.04]", picked === row.strike && "bg-white/[0.06]", isSpot && "border-t border-dashed border-gold/60")}
            >
              <span className="font-mono tabular-nums">
                {row.strike}
                {wall ? <span className="ml-1 text-[9px] uppercase text-gold">{wall === "call wall" ? "CW" : "PW"}</span> : null}
              </span>
              {mode === "net" ? (
                <div className="relative h-2.5">
                  <div className="absolute left-1/2 top-0 h-full w-px bg-white/15" />
                  <div className={cn("absolute top-0 h-full rounded-sm", row.netGex >= 0 ? "bg-bullish" : "bg-bearish")} style={row.netGex >= 0 ? { left: "50%", width: `${(row.netGex / span) * 50}%` } : { right: "50%", width: `${(Math.abs(row.netGex) / span) * 50}%` }} />
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {mode !== "puts" ? <div className="h-2 rounded-sm bg-bullish" style={{ width: `${Math.max(0.5, (row.callGex / span) * 100)}%` }} /> : null}
                  {mode !== "calls" ? <div className="h-2 rounded-sm bg-bearish" style={{ width: `${Math.max(0.5, (row.putGex / span) * 100)}%` }} /> : null}
                </div>
              )}
            </button>
          );
        })}
      </div>
      {allRows.length > rows.length || all ? (
        <button type="button" className="chip mt-2 h-8" onClick={() => setAll(!all)}>{all ? "Show strikes near spot" : `Show all ${allRows.length} strikes`}</button>
      ) : null}
      <p className="mt-2 text-[11px] text-muted-foreground">Dashed line: spot {formatDigits(summary.spot, 2)}. Green is call gamma, red is put gamma, net is calls minus puts. Dollar gamma per 1% move.</p>
    </section>
  );
}

function HedgeSimulator({ summary }: { summary: ChainSummary }) {
  const [movePct, setMovePct] = useState(-3);
  const [loaded, setLoaded] = useState<{ symbol: string; profile: { spot: number; netGex: number }[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const profile = useMemo(() => (summary.profile?.length ? summary.profile : loaded?.symbol === summary.symbol ? loaded.profile : []), [summary.profile, summary.symbol, loaded]);
  const loadProfile = () => {
    setLoading(true);
    setFailed(false);
    fetchChain(summary.symbol)
      .then((chain) => setLoaded({ symbol: summary.symbol, profile: summarizeChain(chain, new Date(), chain.source).profile ?? [] }))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };
  const target = Math.round(summary.spot * (1 + movePct / 100) * 100) / 100;
  const levels = useMemo(() => (profile.length > 2 && movePct !== 0 ? simulate(profile, summary.spot, target, 6) : []), [profile, summary.spot, target, movePct]);
  const last = levels.at(-1);
  return (
    <section className="surface p-3 md:p-4">
      <h2 className="section-title">What happens if price moves?</h2>
      <p className="mb-3 mt-1 text-[12px] text-muted-foreground">Estimated dealer hedging as {summary.symbol} moves, from the chain&apos;s net gamma repriced at each price.</p>
      {profile.length < 3 ? (
        <div className="grid gap-2 text-[13px] text-muted-foreground">
          <p>The simulation reprices every contract in the chain across ±15% of spot. That needs the full chain, a larger download.</p>
          <div><button type="button" className="btn-primary h-10 px-4 text-[13px]" onClick={loadProfile} disabled={loading}>{loading ? "Repricing the chain…" : "Run the simulation"}</button></div>
          {failed ? <p className="text-bearish">The full chain did not load. Try again in a minute.</p> : null}
        </div>
      ) : (
        <>
          <label className="flex items-center gap-3 text-[13px]">
            <span className="w-24 shrink-0 font-mono">{movePct > 0 ? "+" : ""}{movePct}% → {formatDigits(target, 2)}</span>
            <input type="range" min={-10} max={10} step={0.5} value={movePct} onChange={(event) => setMovePct(Number(event.target.value))} className="w-full accent-[#e6b84a]" aria-label="Simulated move in percent" />
          </label>
          {last ? (
            <p className="mt-3 text-[14px]">
              A move to <b>{formatDigits(target, 2)}</b> implies dealers {last.hedge >= 0 ? "buying" : "selling"} about <b className={last.hedge >= 0 ? "text-bullish" : "text-bearish"}>{money(Math.abs(last.hedge))}</b> of {summary.symbol} to stay hedged. {last.note}
            </p>
          ) : movePct === 0 ? <p className="mt-3 text-[13px] text-muted-foreground">Drag the slider to simulate a move.</p> : <p className="mt-3 text-[13px] text-muted-foreground">That move is outside the repriced range (±15%).</p>}
          {levels.length > 1 ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="text-muted-foreground">
                  <tr><th className="py-1 text-left font-medium">Price</th><th className="py-1 text-right font-medium">Net gamma / 1%</th><th className="py-1 text-right font-medium">Cumulative hedge</th><th className="py-1 pl-3 text-left font-medium">Regime</th></tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {levels.map((level) => (
                    <tr key={level.price} className="border-t border-white/[0.05]">
                      <td className="py-1">{formatDigits(level.price, 2)}</td>
                      <td className={cn("py-1 text-right", level.netGex >= 0 ? "text-bullish" : "text-bearish")}>{money(level.netGex)}</td>
                      <td className="py-1 text-right">{level.hedge >= 0 ? "buy " : "sell "}{money(Math.abs(level.hedge))}</td>
                      <td className="py-1 pl-3 font-sans">{level.regime === "long" ? "Long gamma (dampening)" : "Short gamma (amplifying)"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <p className="mt-2 text-[11px] text-muted-foreground">Hedge = −∫ G(s) / (0.01·s) ds over the repriced profile. Assumes open interest and implied vol stay fixed, which they never fully do. Not a forecast.</p>
        </>
      )}
    </section>
  );
}
