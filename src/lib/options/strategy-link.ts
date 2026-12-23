import { encodeLegs, decodeLegs, type StrategyLeg, type StockHedge } from "./strategy";
import { normalizeOptionSymbol } from "./symbol-selection";
import { parseOcc } from "@/lib/sources/occ";

export function strategyHash(symbol: string, legs: StrategyLeg[], hedge: StockHedge | null): string {
  return new URLSearchParams({ legs: encodeLegs(legs, hedge), symbol }).toString();
}

export function strategyFromHash(hash: string, symbol: string, allowLegacy = false) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const raw = params.get("legs");
  const tagged = params.get("symbol");
  if (!raw || (tagged ? normalizeOptionSymbol(tagged) !== symbol : !allowLegacy)) return null;
  const book = decodeLegs(raw);
  // Reject malformed or cross-symbol option contracts even in a legacy shared URL.
  if (!book || book.legs.some((leg) => {
    if (!leg || typeof leg !== "object" || !["call", "put"].includes(leg.right) ||
      ![1, -1].includes(leg.side) || !Number.isFinite(leg.strike) || leg.strike <= 0 ||
      !Number.isFinite(leg.premium) || leg.premium < 0 || !Number.isSafeInteger(leg.quantity) || leg.quantity <= 0) return true;
    if (leg.symbol == null) return !tagged;
    if (typeof leg.symbol !== "string") return true;
    const root = parseOcc(leg.symbol.replace(/\s/g, ""))?.root;
    return root !== symbol.replace(/^_/, "").replace(/\./g, "");
  })) return null;
  if (book.hedge && (!Number.isFinite(book.hedge.shares) || !Number.isFinite(book.hedge.entry))) return null;
  return book;
}
