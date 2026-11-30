"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { useAlerts } from "@/components/alerts/feed";
import { routeQuery } from "@/lib/search/route";
import { alertSummary } from "@/lib/alerts/smart-money";

export interface SearchDoc {
  kind: "ticker" | "page" | "story";
  title: string;
  href: string;
  text: string;
  meta?: string;
}

const EXAMPLES = ["best call flow today", "dark pools this week", "why is NVDA down", "$1M put sweeps in tech", "congress trades", "gamma flip SPY"];

function score(doc: SearchDoc, terms: string[]): number {
  const title = doc.title.toLowerCase();
  const text = doc.text.toLowerCase();
  let total = 0;
  for (const term of terms) {
    if (title === term) total += 10;
    else if (title.startsWith(term)) total += 5;
    else if (title.includes(term)) total += 3;
    else if (text.includes(term)) total += 1;
    else return 0;
  }
  return total + (doc.kind === "ticker" ? 1 : 0);
}

export function SearchView({ docs, known }: { docs: SearchDoc[]; known: string[] }) {
  const [query, setQuery] = useState("");
  const { alerts } = useAlerts();

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q") ?? "";
    const timer = window.setTimeout(() => setQuery(initial), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const routes = useMemo(() => routeQuery(query, known), [query, known]);
  const terms = useMemo(() => query.toLowerCase().replace(/\$/g, "").split(/\s+/).filter((term) => term.length > 1), [query]);
  const hits = useMemo(() => (terms.length ? docs.map((doc) => ({ doc, score: score(doc, terms) })).filter((hit) => hit.score > 0).sort((a, b) => b.score - a.score).slice(0, 24) : []), [docs, terms]);
  const alertHits = useMemo(() => {
    if (!terms.length) return [];
    return alerts.filter((alert) => terms.every((term) => `${alert.ticker} ${alert.label} ${alert.detail} ${alert.type}`.toLowerCase().includes(term))).slice(0, 8);
  }, [alerts, terms]);

  const update = (next: string) => {
    setQuery(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("q", next);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  };

  return (
    <div className="grid gap-5">
      <label className="surface flex items-center gap-3 px-4 py-3">
        <Search className="size-5 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(event) => update(event.target.value)}
          placeholder="Ticker, topic, or a plain question: “best call flow today”"
          className="w-full bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/70"
          aria-label="Search"
        />
      </label>
      {!query ? (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" className="chip h-8" onClick={() => update(example)}>{example}</button>
          ))}
        </div>
      ) : null}
      {routes.length ? (
        <section>
          <h2 className="section-title mb-2">Best match</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {routes.map((route) => (
              <Link key={route.href} href={route.href} className="surface accent-top flex items-center justify-between gap-3 px-4 py-3 hover:-translate-y-0.5">
                <span>
                  <span className="block text-[14px] font-semibold">{route.label}</span>
                  <span className="block text-[12px] text-muted-foreground">{route.reason}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-gold" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {hits.length ? (
        <section>
          <h2 className="section-title mb-2">Tickers, pages and stories</h2>
          <ul className="grid gap-1.5">
            {hits.map(({ doc }) => (
              <li key={doc.href}>
                <Link href={doc.href} className="flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 hover:bg-white/[0.04]">
                  <span className="min-w-0">
                    <span className="mr-2 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">{doc.kind}</span>
                    <span className="text-[14px]">{doc.title}</span>
                  </span>
                  {doc.meta ? <span className="shrink-0 text-[11px] text-muted-foreground">{doc.meta}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {alertHits.length ? (
        <section>
          <h2 className="section-title mb-2">Matching alerts</h2>
          <ul className="grid gap-1.5">
            {alertHits.map((alert) => (
              <li key={alert.id} className="rounded-lg px-3 py-2 text-[13px] hover:bg-white/[0.04]">
                <Link href={`/alerts/?t=${alert.ticker}`}>{alertSummary(alert)}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {query && !routes.length && !hits.length && !alertHits.length ? <p className="text-[13px] text-muted-foreground">Nothing matched “{query}”. Try a ticker, or ask the <Link className="underline" href={`/terminal/?q=${encodeURIComponent(query)}`}>AI analyst</Link>.</p> : null}
    </div>
  );
}
