/** Track record from the logged intel history. Nothing here is shown until enough calls resolve. */
export interface IntelHistory {
  since?: string;
  updatedAt?: string;
  days?: Record<string, { pulse: number | null; ratings: Record<string, number>; spots: Record<string, number> }>;
}

export interface TrackRecord {
  since: string | null;
  sessions: number;
  /** Directional calls (rating >= 6.5 or <= 3.5) whose 5-session forward return is known. */
  resolved: number;
  hits: number;
  hitRate: number | null;
  minimum: number;
}

export function trackRecord(history: IntelHistory | null, horizon = 5, minimum = 30): TrackRecord {
  const days = Object.keys(history?.days ?? {}).sort();
  let resolved = 0;
  let hits = 0;
  for (let index = 0; index + horizon < days.length; index++) {
    const start = history!.days![days[index]];
    const end = history!.days![days[index + horizon]];
    for (const [symbol, rating] of Object.entries(start.ratings ?? {})) {
      if (rating < 6.5 && rating > 3.5) continue;
      const from = start.spots?.[symbol];
      const to = end.spots?.[symbol];
      if (!(from > 0) || !(to > 0)) continue;
      resolved += 1;
      if ((rating >= 6.5 && to > from) || (rating <= 3.5 && to < from)) hits += 1;
    }
  }
  return { since: history?.since ?? days[0] ?? null, sessions: days.length, resolved, hits, hitRate: resolved >= minimum ? hits / resolved : null, minimum };
}
