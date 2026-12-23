export const SYMBOL_EVENT = "tradehax:option-symbol";

/** Cboe index roots may use a leading underscore (e.g. _SPX). */
export function normalizeOptionSymbol(input: string): string | null {
  const symbol = input.trim().toUpperCase();
  return /^_?[A-Z][A-Z0-9.]{0,9}$/.test(symbol) ? symbol : null;
}

export function symbolFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  for (const key of ["s", "t"]) {
    const value = params.get(key);
    const symbol = value && normalizeOptionSymbol(value);
    if (symbol) return symbol;
  }
  return null;
}

export function symbolUrl(url: URL, symbol: string, previousSymbol = symbolFromSearch(url.search) ?? "SPY"): URL {
  const next = new URL(url.href);
  next.searchParams.set("s", symbol);
  next.searchParams.delete("t");
  if (previousSymbol !== symbol && next.hash.startsWith("#legs=")) next.hash = "";
  return next;
}
