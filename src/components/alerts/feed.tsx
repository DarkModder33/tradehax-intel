"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Check, Minus } from "lucide-react";
import { ALERT_LABELS, ALERT_TYPES, alertTime, flowAlerts, offexAlerts, type Alert, type AlertType, type OffexPrintLike, type PrintLike } from "@/lib/alerts/feed";
import { alertSummary, daysToExpiry, feedContext, flowFields, smartMoneyScore, type SmartScore } from "@/lib/alerts/smart-money";
import { workerConnected, workerUrl } from "@/lib/live/worker";
import { datasetUrl } from "@/lib/sources/manifest";
import { bestTickerPath } from "@/lib/ticker/route";
import { cn } from "@/lib/utils";
import { usePlan } from "@/components/account/use-plan";
import { ProLock } from "@/components/account/pro-gate";

const REFRESH_MS = 30_000;

export interface TickerMeta {
  sector?: string;
  mcap?: number | null;
  name?: string;
}

export function useAlerts(ticker?: string) {
  const [stored, setStored] = useState<Alert[]>([]);
  const [live, setLive] = useState<Alert[]>([]);
  const [asOf, setAsOf] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [liveAt, setLiveAt] = useState<number | null>(null);
  // The live tape (30 s polling of the worker) is a Pro feature; free visitors get the stored feed
  // rebuilt on every data run.
  const pro = usePlan() === "pro";

  useEffect(() => {
    let stop = false;
    fetch(datasetUrl("alerts.json"), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((body: { alerts?: Alert[]; meta?: { asOf?: string } }) => {
        if (stop) return;
        setStored(body.alerts ?? []);
        setAsOf(body.meta?.asOf ?? null);
        setStatus("ready");
      })
      .catch(() => !stop && setStatus("error"));
    return () => {
      stop = true;
    };
  }, []);

  useEffect(() => {
    if (!workerConnected() || !pro) return;
    let stop = false;
    const load = async () => {
      try {
        const query = new URLSearchParams({ minPremium: "250000", limit: "800" });
        if (ticker) query.set("symbol", ticker);
        const [tape, offex] = await Promise.all([
          fetch(`${workerUrl()}/v1/flow?${query}`, { cache: "no-store" }).then((response) => (response.ok ? response.json() : { prints: [] })),
          fetch(`${workerUrl()}/v1/offex?limit=1000${ticker ? `&symbol=${ticker}` : ""}`, { cache: "no-store" }).then((response) => (response.ok ? response.json() : { prints: [] })),
        ]) as [{ prints?: PrintLike[] }, { prints?: OffexPrintLike[] }];
        if (stop) return;
        setLive([...flowAlerts(tape.prints ?? []), ...offexAlerts(offex.prints ?? [])]);
        setLiveAt(Date.now());
        setStatus((current) => (current === "error" ? "ready" : current));
      } catch {
        // The stored feed still renders without the worker.
      }
    };
    void load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [ticker, pro]);

  const alerts = useMemo(() => {
    const byId = new Map<string, Alert>();
    for (const alert of [...stored, ...live]) byId.set(alert.id, alert);
    return [...byId.values()]
      .filter((alert) => !ticker || alert.ticker === ticker)
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  }, [stored, live, ticker]);

  return { alerts, asOf, status, liveAt };
}

function Sentiment({ value }: { value: Alert["sentiment"] }) {
  return (
    <span className={cn("text-[11px] font-medium", value === "Bullish" ? "text-bullish" : value === "Bearish" ? "text-bearish" : "text-muted-foreground")}>
      {value}
    </span>
  );
}

export function ScorePill({ score, direction, compact = false }: { score: number; direction: Alert["sentiment"]; compact?: boolean }) {
  return (
    <span
      className={cn("pill font-mono tabular-nums", direction === "Bullish" ? "pill-bull" : direction === "Bearish" ? "pill-bear" : "")}
      title="Smart Money Score: a 0-100 checklist over side, premium, expiry, size, repeats and sweep. See Methodology."
    >
      {compact ? "" : `${direction} `}
      {score}
      <span className="opacity-60">/100</span>
    </span>
  );
}

function AlertCard({ alert, scored, meta }: { alert: Alert; scored: SmartScore | null; meta?: TickerMeta }) {
  return (
    <li className="surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={bestTickerPath(alert.ticker)} className="font-mono text-[15px] font-semibold hover:text-gold">{alert.ticker}</Link>
        <span className="text-[13px] font-medium">{alert.label}</span>
        <span className="font-mono text-[13px]">{alert.value}</span>
        <span className="ml-auto flex items-center gap-2">
          {scored ? <ScorePill score={scored.score} direction={scored.direction} /> : <Sentiment value={alert.sentiment} />}
        </span>
      </div>
      <p className="mt-1.5 text-[13.5px] leading-snug text-foreground/90">{scored?.summary ?? alertSummary(alert)}</p>
      {scored ? (
        <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {scored.checks.map((check) => (
            <li key={check.key} className={cn("flex items-start gap-1.5 text-[12px] leading-snug", check.passed ? "text-foreground/85" : "text-muted-foreground")}>
              {check.passed ? <Check className="mt-0.5 size-3.5 shrink-0 text-bullish" aria-label="passed" /> : <Minus className="mt-0.5 size-3.5 shrink-0 opacity-50" aria-label="not met" />}
              <span>
                <span className="font-medium">{check.label}</span> <span className="font-mono text-[11px] opacity-70">+{check.points}</span>
                <span className="block text-[11.5px] text-muted-foreground">{check.note}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 text-[11px] text-muted-foreground">
        {alertTime(alert)} ET · {alert.detail}
        {meta?.sector ? ` · ${meta.sector}` : ""} · {alert.source}
      </p>
    </li>
  );
}

function DenseRow({ alert, scored }: { alert: Alert; scored: SmartScore | null }) {
  return (
    <li className="grid grid-cols-[3.25rem_3.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 py-2 font-mono text-[12px] tabular-nums">
      <span className="text-muted-foreground">{alertTime(alert)}</span>
      <Link href={bestTickerPath(alert.ticker)} className="font-semibold hover:text-gold">{alert.ticker}</Link>
      <span className="truncate">
        <span className="font-sans text-foreground/90">{alert.label}</span> {alert.value} <span className="text-muted-foreground max-sm:hidden">{alert.detail}</span>
      </span>
      <span className="text-right">{scored ? <ScorePill score={scored.score} direction={scored.direction} compact /> : <Sentiment value={alert.sentiment} />}</span>
    </li>
  );
}

/** Compact alert list for the home page and ticker pages. */
export function AlertsStrip({ ticker, tickers, limit = 8, title = "Latest alerts", sort = "time" }: { ticker?: string; tickers?: string[]; limit?: number; title?: string; sort?: "time" | "score" }) {
  const { alerts: all, status } = useAlerts(ticker);
  const alerts = useMemo(() => (tickers?.length ? all.filter((alert) => tickers.includes(alert.ticker)) : all), [all, tickers]);
  const context = useMemo(() => feedContext(alerts), [alerts]);
  const rows = useMemo(() => {
    const scored = alerts.map((alert) => ({ alert, scored: smartMoneyScore(alert, context) }));
    if (sort === "score") {
      const newest = alerts.reduce((max, alert) => Math.max(max, Date.parse(alert.at) || 0), 0);
      const dayAgo = newest - 36 * 3_600_000;
      return scored.filter((row) => row.scored && Date.parse(row.alert.at) >= dayAgo).sort((a, b) => (b.scored?.score ?? 0) - (a.scored?.score ?? 0) || (a.alert.at < b.alert.at ? 1 : -1)).slice(0, limit);
    }
    return scored.slice(0, limit);
  }, [alerts, context, limit, sort]);
  return (
    <section aria-label={title}>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="section-title">{title}</h2>
        <Link href={ticker ? `/alerts/?t=${ticker}` : "/alerts/"} className="text-xs text-muted-foreground hover:text-foreground">
          All alerts →
        </Link>
      </div>
      <div className="surface px-3">
        {status === "loading" && !rows.length ? (
          <p className="py-3 text-xs text-muted-foreground">Loading alerts…</p>
        ) : rows.length === 0 ? (
          <p className="py-3 text-xs text-muted-foreground">{ticker ? `No ${ticker} alerts in the last week.` : tickers?.length ? "No alerts on your names in the last week." : sort === "score" ? "No scored prints in the last 36 hours." : "No alerts in the feed yet."}</p>
        ) : (
          <ul className="divide-y divide-white/[0.04]">
            {rows.map(({ alert, scored }) => (
              <DenseRow key={alert.id} alert={alert} scored={scored} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const CAPS = [
  { key: "all", label: "Any market cap" },
  { key: "mega", label: "Mega ($200B+)", test: (cap: number) => cap >= 200e9 },
  { key: "large", label: "Large ($10B-200B)", test: (cap: number) => cap >= 10e9 && cap < 200e9 },
  { key: "mid", label: "Mid ($2B-10B)", test: (cap: number) => cap >= 2e9 && cap < 10e9 },
  { key: "small", label: "Small (under $2B)", test: (cap: number) => cap < 2e9 },
  { key: "etf", label: "ETFs and unlisted caps" },
] as const;

const EXPIRIES = [
  { key: "all", label: "Any expiry" },
  { key: "7", label: "7 days or less" },
  { key: "30", label: "30 days or less" },
  { key: "long", label: "Over 30 days" },
] as const;

const PREMIUMS = [
  { key: "0", label: "Any premium" },
  { key: "500000", label: "$500K+" },
  { key: "1000000", label: "$1M+" },
  { key: "5000000", label: "$5M+" },
] as const;

export type AlertFilters = {
  ticker: string;
  types: AlertType[];
  sentiment: "all" | Alert["sentiment"];
  sector: string;
  cap: (typeof CAPS)[number]["key"];
  expiry: (typeof EXPIRIES)[number]["key"];
  premium: (typeof PREMIUMS)[number]["key"];
  minScore: number;
  sort: "time" | "score";
};

export const DEFAULT_FILTERS: AlertFilters = { ticker: "", types: [], sentiment: "all", sector: "all", cap: "all", expiry: "all", premium: "0", minScore: 0, sort: "time" };

/** Query-string filters: ?t=NVDA&type=sweep,block&side=Bullish&sector=Technology&expiry=7&premium=1000000&score=60&sort=score */
export function readFilters(search: string): AlertFilters {
  const params = new URLSearchParams(search);
  const types = (params.get("type") ?? "").split(",").filter((type): type is AlertType => (ALERT_TYPES as readonly string[]).includes(type));
  const side = params.get("side");
  const pick = <T extends string>(value: string | null, allowed: readonly { key: T }[], fallback: T): T => (allowed.some((item) => item.key === value) ? (value as T) : fallback);
  return {
    ticker: (params.get("t") ?? "").toUpperCase(),
    types,
    sentiment: side === "Bullish" || side === "Bearish" ? side : "all",
    sector: params.get("sector") ?? "all",
    cap: pick(params.get("cap"), CAPS, "all"),
    expiry: pick(params.get("expiry"), EXPIRIES, "all"),
    premium: pick(params.get("premium"), PREMIUMS, "0"),
    minScore: Math.max(0, Math.min(100, Number(params.get("score") ?? 0) || 0)),
    sort: params.get("sort") === "score" ? "score" : "time",
  };
}

/** The full /alerts/ feed: Smart Money Score, one-line summaries and every filter, all client-side. */
export function AlertsFeed({ meta = {} }: { meta?: Record<string, TickerMeta> }) {
  const [filters, setFilters] = useState<AlertFilters>(DEFAULT_FILTERS);
  const set = (patch: Partial<AlertFilters>) => setFilters((current) => ({ ...current, ...patch }));

  useEffect(() => {
    const timer = window.setTimeout(() => setFilters(readFilters(window.location.search)), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const pro = usePlan() === "pro";
  const clean = filters.ticker.trim().toUpperCase();
  const { alerts, asOf, status, liveAt } = useAlerts(/^[A-Z][A-Z0-9.]{0,9}$/.test(clean) ? clean : undefined);
  const context = useMemo(() => feedContext(alerts), [alerts]);
  const scored = useMemo(() => alerts.map((alert) => ({ alert, scored: smartMoneyScore(alert, context) })), [alerts, context]);
  const counts = useMemo(() => {
    const out = new Map<AlertType, number>();
    for (const alert of alerts) out.set(alert.type, (out.get(alert.type) ?? 0) + 1);
    return out;
  }, [alerts]);
  const sectors = useMemo(() => [...new Set(alerts.map((alert) => meta[alert.ticker]?.sector).filter((value): value is string => Boolean(value)))].sort(), [alerts, meta]);

  const shown = useMemo(() => {
    const minPremium = Number(filters.premium);
    const rows = scored.filter(({ alert, scored: score }) => {
      if (filters.types.length && !filters.types.includes(alert.type)) return false;
      if (filters.sentiment !== "all" && alert.sentiment !== filters.sentiment) return false;
      const info = meta[alert.ticker];
      if (filters.sector !== "all" && info?.sector !== filters.sector) return false;
      if (filters.cap !== "all") {
        const cap = info?.mcap;
        const bucket = CAPS.find((item) => item.key === filters.cap);
        if (filters.cap === "etf") {
          if (cap != null && cap > 0) return false;
        } else if (!(cap != null && cap > 0 && bucket && "test" in bucket && bucket.test(cap))) return false;
      }
      if (filters.expiry !== "all") {
        const fields = flowFields(alert);
        const dte = fields ? daysToExpiry(fields.expiry, alert.at) : null;
        if (dte == null) return false;
        if (filters.expiry === "7" && dte > 7) return false;
        if (filters.expiry === "30" && dte > 30) return false;
        if (filters.expiry === "long" && dte <= 30) return false;
      }
      if (minPremium > 0 && !((alert.amount ?? 0) >= minPremium)) return false;
      if (pro && filters.minScore > 0 && !(score && score.score >= filters.minScore)) return false;
      return true;
    });
    if (pro && filters.sort === "score") rows.sort((a, b) => (b.scored?.score ?? -1) - (a.scored?.score ?? -1) || (a.alert.at < b.alert.at ? 1 : -1));
    return rows.slice(0, 200);
  }, [scored, filters, meta, pro]);

  const toggle = (type: AlertType) => set({ types: filters.types.includes(type) ? filters.types.filter((item) => item !== type) : [...filters.types, type] });
  const active = JSON.stringify({ ...filters, ticker: "" }) !== JSON.stringify({ ...DEFAULT_FILTERS, ticker: "" }) || Boolean(filters.ticker);
  const select = "h-9 rounded-lg border border-white/[0.1] bg-transparent px-2.5 text-[13px]";

  return (
    <div className="grid gap-4">
      <div className="surface grid gap-3 p-3 md:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={filters.ticker}
            onChange={(event) => set({ ticker: event.target.value.toUpperCase() })}
            placeholder="Ticker"
            aria-label="Filter by ticker"
            className="h-9 w-28 rounded-lg border border-white/[0.1] bg-transparent px-2.5 font-mono uppercase outline-none placeholder:text-muted-foreground focus:border-white/25"
          />
          {(["all", "Bullish", "Bearish"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={filters.sentiment === value} className={cn("chip h-9", filters.sentiment === value && "chip-active", value === "Bullish" && filters.sentiment === value && "text-bullish", value === "Bearish" && filters.sentiment === value && "text-bearish")} onClick={() => set({ sentiment: value })}>
              {value === "all" ? "Bullish + bearish" : value}
            </button>
          ))}
          {pro ? (
            <select aria-label="Sort" className={select} value={filters.sort} onChange={(event) => set({ sort: event.target.value as AlertFilters["sort"] })}>
              <option value="time">Newest first</option>
              <option value="score">Highest score first</option>
            </select>
          ) : null}
          {active ? (
            <button type="button" className="chip h-9" onClick={() => setFilters(DEFAULT_FILTERS)}>Reset</button>
          ) : null}
        </div>
        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 md:flex-wrap [&>*]:shrink-0">
          <button type="button" className={cn("chip", filters.types.length === 0 && "chip-active")} onClick={() => set({ types: [] })}>All types</button>
          {ALERT_TYPES.map((type) => (
            <button key={type} type="button" aria-pressed={filters.types.includes(type)} className={cn("chip", filters.types.includes(type) && "chip-active")} onClick={() => toggle(type)}>
              {ALERT_LABELS[type]}
              <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">{counts.get(type) ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap">
          <select aria-label="Sector" className={select} value={filters.sector} onChange={(event) => set({ sector: event.target.value })}>
            <option value="all">Any sector</option>
            {sectors.map((sector) => <option key={sector} value={sector}>{sector}</option>)}
          </select>
          <select aria-label="Market cap" className={select} value={filters.cap} onChange={(event) => set({ cap: event.target.value as AlertFilters["cap"] })}>
            {CAPS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          <select aria-label="Expiry" className={select} value={filters.expiry} onChange={(event) => set({ expiry: event.target.value as AlertFilters["expiry"] })}>
            {EXPIRIES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          <select aria-label="Premium" className={select} value={filters.premium} onChange={(event) => set({ premium: event.target.value as AlertFilters["premium"] })}>
            {PREMIUMS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          {pro ? (
            <label className="col-span-2 flex items-center gap-2 text-[12px] text-muted-foreground md:col-span-1">
              Min score
              <input type="range" min={0} max={90} step={10} value={filters.minScore} onChange={(event) => set({ minScore: Number(event.target.value) })} aria-label="Minimum Smart Money Score" className="w-28 accent-[var(--gold)]" />
              <span className="w-8 font-mono text-foreground">{filters.minScore}</span>
            </label>
          ) : (
            <span className="col-span-2 md:col-span-1"><ProLock feature="score-filters" label="Filter and sort by score" /></span>
          )}
        </div>
      </div>
      <p className="text-[12px] text-muted-foreground">
        {shown.length} shown of {alerts.length}. Filings and daily signals as of{" "}
        {asOf ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(asOf)) + " ET" : "n/a"}
        {liveAt ? ". Live tape refreshes every 30 s, about 15 min delayed." : pro ? ". Tape is offline; showing the stored feed." : <>. Free plan: the feed updates with each data run. <Link href="/plans/?f=live-tape" className="text-gold underline-offset-2 hover:underline">Live tape is Pro</Link>.</>}{" "}
        Scores are a rule checklist, not a forecast. <Link href="/about/methodology/#smart-money" className="underline underline-offset-2 hover:text-foreground">How it is scored</Link>
      </p>
      {status === "loading" && !shown.length ? (
        <p className="surface px-4 py-4 text-sm text-muted-foreground">Loading alerts…</p>
      ) : status === "error" && !shown.length ? (
        <p className="surface px-4 py-4 text-sm text-muted-foreground">The alert feed did not load. It is rebuilt with every data run.</p>
      ) : shown.length === 0 ? (
        <p className="surface px-4 py-4 text-sm text-muted-foreground">No alerts match these filters. Sector, market cap and expiry filters only match prints with that field.</p>
      ) : (
        <ul className="grid gap-2.5">
          {shown.map(({ alert, scored: score }) => (
            <AlertCard key={alert.id} alert={alert} scored={score} meta={meta[alert.ticker]} />
          ))}
        </ul>
      )}
    </div>
  );
}
