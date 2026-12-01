"use client";

import { useEffect, useSyncExternalStore } from "react";
import { DEFAULT_UNIVERSE } from "@/lib/live/universe";
import { fetchQuotes, quoteEnabled, QUOTE_BATCH, QUOTE_POLL_MS, type LiveQuote, type Session } from "@/lib/live/quote";

/**
 * One shared poller for every live price on the page: components register symbols, and a single
 * request every 30 s (while the tab is visible) fetches them all. Static prices stay as the
 * fallback until it answers, and are labelled delayed if it fails.
 */
interface Snapshot {
  session: Session | null;
  quotes: Record<string, LiveQuote>;
  failed: boolean;
  version: number;
}

const COVERED = new Set<string>(DEFAULT_UNIVERSE);
const counts = new Map<string, number>();
const listeners = new Set<() => void>();
let snap: Snapshot = { session: null, quotes: {}, failed: false, version: 0 };
let timer: number | undefined;
let inflight = false;
let pending = false;

const emit = () => listeners.forEach((fn) => fn());

async function poll() {
  window.clearTimeout(timer);
  timer = undefined;
  const symbols = [...counts.keys()];
  if (!symbols.length) return;
  if (inflight) {
    pending = true;
    return;
  }
  if (document.visibilityState !== "hidden") {
    inflight = true;
    try {
      const all: Record<string, LiveQuote> = { ...snap.quotes };
      let session: Session | null = snap.session;
      // The Worker takes up to 8 symbols per request (Cloudflare subrequest limit); fetch the chunks in parallel.
      const chunks: string[][] = [];
      for (let i = 0; i < symbols.length; i += QUOTE_BATCH) chunks.push(symbols.slice(i, i + QUOTE_BATCH));
      const results = await Promise.allSettled(chunks.map((chunk) => fetchQuotes(chunk)));
      const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      if (!ok.length) throw new Error("all quote requests failed");
      for (const data of ok) {
        Object.assign(all, data.quotes);
        session = data.session;
      }
      snap = { session, quotes: all, failed: false, version: snap.version + 1 };
    } catch {
      snap = { ...snap, failed: true, version: snap.version + 1 };
    } finally {
      inflight = false;
    }
    emit();
  }
  if (pending) {
    pending = false;
    return poll();
  }
  if (counts.size) timer = window.setTimeout(poll, QUOTE_POLL_MS);
}

let kick: number | undefined;
function register(symbols: string[]) {
  let added = false;
  for (const s of symbols) {
    counts.set(s, (counts.get(s) ?? 0) + 1);
    if (!(s in snap.quotes)) added = true;
  }
  if (added || timer === undefined) {
    window.clearTimeout(kick);
    kick = window.setTimeout(poll, 50);
  }
  return () => {
    for (const s of symbols) {
      const n = (counts.get(s) ?? 1) - 1;
      if (n <= 0) counts.delete(s);
      else counts.set(s, n);
    }
    if (!counts.size) {
      window.clearTimeout(timer);
      timer = undefined;
    }
  };
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && counts.size) void poll();
  });
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const getSnap = () => snap;
const SERVER: Snapshot = { session: null, quotes: {}, failed: false, version: 0 };
const getServer = () => SERVER;

export function useLiveQuotes(symbols: string[]): { session: Session | null; quotes: Record<string, LiveQuote>; failed: boolean } {
  // The Worker only serves the covered universe; other symbols keep their static prices.
  const key = [...new Set(symbols.map((s) => s.toUpperCase().replace("BRK.B", "BRKB")).filter((s) => COVERED.has(s)))].sort().join(",");
  const state = useSyncExternalStore(subscribe, getSnap, getServer);
  useEffect(() => {
    if (!key || !quoteEnabled()) return;
    return register(key.split(","));
  }, [key]);
  if (!quoteEnabled()) return { session: null, quotes: {}, failed: true };
  return { session: state.session, quotes: state.quotes, failed: state.failed };
}
