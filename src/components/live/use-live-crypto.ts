"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  CRYPTO_BATCH,
  CRYPTO_POLL_MS,
  CRYPTO_UNIVERSE,
  cryptoEnabled,
  fetchCryptoQuotes,
  type CryptoQuote,
} from "@/lib/live/crypto";

interface Snapshot {
  quotes: Record<string, CryptoQuote>;
  source: string | null;
  failed: boolean;
  version: number;
}

const COVERED = new Set<string>(CRYPTO_UNIVERSE);
const counts = new Map<string, number>();
const listeners = new Set<() => void>();
let snap: Snapshot = { quotes: {}, source: null, failed: false, version: 0 };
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
      const all: Record<string, CryptoQuote> = { ...snap.quotes };
      let source: string | null = snap.source;
      const chunks: string[][] = [];
      for (let i = 0; i < symbols.length; i += CRYPTO_BATCH) chunks.push(symbols.slice(i, i + CRYPTO_BATCH));
      const results = await Promise.allSettled(chunks.map((chunk) => fetchCryptoQuotes(chunk)));
      const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      if (!ok.length) throw new Error("all crypto requests failed");
      for (const data of ok) {
        Object.assign(all, data.quotes);
        source = data.source;
      }
      snap = { quotes: all, source, failed: false, version: snap.version + 1 };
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
  if (counts.size) timer = window.setTimeout(poll, CRYPTO_POLL_MS);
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
    kick = window.setTimeout(poll, 40);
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
const SERVER: Snapshot = { quotes: {}, source: null, failed: false, version: 0 };
const getServer = () => SERVER;

export function useLiveCrypto(symbols: string[]): {
  quotes: Record<string, CryptoQuote>;
  source: string | null;
  failed: boolean;
} {
  const key = [...new Set(symbols.map((s) => s.toUpperCase().replace(/USDT$|USD$/, "")).filter((s) => COVERED.has(s)))]
    .sort()
    .join(",");
  const state = useSyncExternalStore(subscribe, getSnap, getServer);
  useEffect(() => {
    if (!key || !cryptoEnabled()) return;
    return register(key.split(","));
  }, [key]);
  if (!cryptoEnabled()) return { quotes: {}, source: null, failed: true };
  return { quotes: state.quotes, source: state.source, failed: state.failed };
}
