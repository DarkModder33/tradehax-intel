/** Deterministic stories from stored datasets. No model, and no number that is not in the input. */

export const DISCLAIMER = "Auto-generated from market data — not investment advice.";

export const THRESHOLDS = {
  moverAbs: 0.08,
  moverMild: 0.05,
  moverRvol: 1.5,
  rotationSpread: 0.04,
  shortChange: 10,
  shortDays: 5,
  ftdNotional: 20_000_000,
  insiderOwners: 2,
  oiChangeAbs: 500,
  oiChangeFrac: 0.25,
  earningsGap: 0.02,
  macroPoints: 0.1,
  ivRankHigh: 0.9,
  ivRankLow: 0.1,
  cap: 10,
  perType: 3,
  staleShortDays: 45,
  flowSpikeRatio: 2.5,
  flowSpikeMinContracts: 250_000,
  flowSpikeMinSessions: 5,
  gammaMinAbs: 50_000_000,
  insiderWindowDays: 14,
  inputMaxAgeHours: 36,
};

/** Days a story's underlying data may age before it is no longer news, by type. */
export const STALE_DAYS = { mover: 4, rotation: 4, short: 45, ftd: 60, insider: 21, unusual: 4, earnings: 10, macro: 10, iv: 4, flow: 3, gamma: 3 };

/** Keep the full archive (Motley Fool-style). Age cutoff is effectively off; hard cap is high. */
export function mergeStories(previous, next, keepDays = 3650, now = new Date()) {
  const map = new Map();
  const cutoff = now.getTime() - keepDays * 86_400_000;
  for (const story of [...(previous ?? []), ...(next ?? [])]) {
    const when = Date.parse(`${story.day}T00:00:00Z`);
    if (Number.isFinite(when) && when < cutoff) continue;
    map.set(story.id, story);
  }
  return [...map.values()].sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1)).slice(0, 5000);
}
