"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { fetchChain, type ChainSnapshot } from "@/lib/sources/cboe";
import { normalizeOptionSymbol, symbolFromSearch, symbolUrl, SYMBOL_EVENT } from "@/lib/options/symbol-selection";

export function useChain(symbol: string) {
  const [result, setResult] = useState<{ symbol: string; chain: ChainSnapshot | null; error: string | null } | null>(null);
  useEffect(() => {
    let stopped = false;
    fetchChain(symbol)
      .then((chain) => {
        if (!stopped) setResult({ symbol, chain, error: null });
      })
      .catch((err: unknown) => {
        if (!stopped) setResult({ symbol, chain: null, error: err instanceof Error ? err.message : "The chain did not load." });
      });
    return () => { stopped = true; };
  }, [symbol]);

  // Never display a prior ticker's chain beneath the new ticker.
  const current = result?.symbol === symbol ? result : null;
  return { chain: current?.chain ?? null, error: current?.error ?? null, loading: current == null };
}

const readQuery = () => symbolFromSearch(window.location.search);
const readServerQuery = () => null;
function subscribeQuery(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(SYMBOL_EVENT, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(SYMBOL_EVENT, listener);
  };
}

/** Identical server and initial client snapshots prevent static-export hydration mismatches. */
export function useOptionSymbol(initial?: string, fixedSymbol = false) {
  const query = useSyncExternalStore(subscribeQuery, readQuery, readServerQuery);
  const symbol = fixedSymbol ? initial ?? "SPY" : query ?? initial ?? "SPY";
  function setSymbol(input: string) {
    const next = normalizeOptionSymbol(input);
    if (!next || fixedSymbol) return;
    const url = symbolUrl(new URL(window.location.href), next, symbol);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    window.dispatchEvent(new Event(SYMBOL_EVENT));
  }
  return [symbol, setSymbol] as const;
}
