/**
 * Dealer hedging simulation over the repriced gamma profile.
 * netGex(s) is the change in dealer dollar delta for a 1% move at spot s, using the naive
 * open-interest sign (dealers long calls, short puts). Moving from s0 to s1,
 * dealer dollar delta changes by ∫ netGex(s) / (0.01 s) ds, and dealers trade the opposite to
 * stay hedged. Positive = dealers buy, negative = dealers sell. IV and open interest are held fixed.
 */
export interface ProfilePoint {
  spot: number;
  netGex: number;
}

export interface SimLevel {
  price: number;
  /** Cumulative dealer hedge flow from spot to this price, in dollars. */
  hedge: number;
  /** Net gamma per 1% at this price. */
  netGex: number;
  regime: "long" | "short";
  note: string;
}

export function interpolate(profile: ProfilePoint[], spot: number): number | null {
  if (profile.length < 2) return null;
  const sorted = [...profile].sort((a, b) => a.spot - b.spot);
  if (spot < sorted[0].spot || spot > sorted[sorted.length - 1].spot) return null;
  for (let index = 1; index < sorted.length; index++) {
    const left = sorted[index - 1];
    const right = sorted[index];
    if (spot <= right.spot) {
      const weight = right.spot === left.spot ? 0 : (spot - left.spot) / (right.spot - left.spot);
      return left.netGex + (right.netGex - left.netGex) * weight;
    }
  }
  return sorted[sorted.length - 1].netGex;
}

/** Dealer hedge flow (dollars) for a move from s0 to s1, by trapezoid integration. */
export function hedgeFlow(profile: ProfilePoint[], s0: number, s1: number, steps = 200): number | null {
  if (s0 === s1) return 0;
  let total = 0;
  const ds = (s1 - s0) / steps;
  let prev = interpolate(profile, s0);
  if (prev == null) return null;
  let prevS = s0;
  for (let index = 1; index <= steps; index++) {
    const s = s0 + ds * index;
    const g = interpolate(profile, s);
    if (g == null) return null;
    total += ((prev / (0.01 * prevS) + g / (0.01 * s)) / 2) * ds;
    prev = g;
    prevS = s;
  }
  return -total;
}

export function strikeStep(spot: number): number {
  if (spot >= 500) return 5;
  if (spot >= 100) return 2.5;
  if (spot >= 25) return 1;
  return 0.5;
}

export function simulate(profile: ProfilePoint[], spot: number, target: number, maxLevels = 8): SimLevel[] {
  if (!(spot > 0) || !(target > 0) || target === spot) return [];
  const step = strikeStep(spot);
  const up = target > spot;
  const levels: number[] = [];
  let next = up ? Math.ceil((spot + 1e-9) / step) * step : Math.floor((spot - 1e-9) / step) * step;
  while ((up ? next < target : next > target) && levels.length < 60) {
    levels.push(Math.round(next * 100) / 100);
    next += up ? step : -step;
  }
  levels.push(target);
  // Thin out to maxLevels evenly, always keeping the target.
  const picked = levels.length <= maxLevels ? levels : [...levels.filter((_, index) => index % Math.ceil(levels.length / (maxLevels - 1)) === 0).slice(0, maxLevels - 1), target];
  const out: SimLevel[] = [];
  for (const price of [...new Set(picked)]) {
    const hedge = hedgeFlow(profile, spot, price);
    const netGex = interpolate(profile, price);
    if (hedge == null || netGex == null) break;
    const regime = netGex >= 0 ? "long" : "short";
    out.push({
      price,
      hedge,
      netGex,
      regime,
      note: regime === "long"
        ? `Dealers long gamma here: they ${up ? "sell into the rally" : "buy the dip"}, which tends to slow the move.`
        : `Dealers short gamma here: they ${up ? "buy into the rally" : "sell into the drop"}, which can speed the move up.`,
    });
  }
  return out;
}
