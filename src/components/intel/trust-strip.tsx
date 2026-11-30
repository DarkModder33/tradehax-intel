import Link from "next/link";
import type { TrackRecord } from "@/lib/intel/track";

export function etStamp(iso: string | null | undefined, withDay = true): string {
  if (!iso) return "n/a";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "n/a";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...(withDay ? { month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" }).format(date) + " ET";
}

const SOURCES = ["Cboe delayed option chains", "Alpaca SIP tape (15 min delay)", "FINRA ATS and short interest", "SEC EDGAR Form 4 and 13F", "House Clerk disclosures", "Nasdaq screener and earnings", "FRED rates"];

export function TrustStrip({ generatedAt, track, datasets }: { generatedAt: string | null; track: TrackRecord; datasets: number }) {
  return (
    <section aria-labelledby="trust-title" className="surface p-5">
      <h2 id="trust-title" className="section-title">Why you can check our work</h2>
      <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <p className="eyebrow uppercase">Methodology</p>
          <p className="mt-1 text-[13px] leading-snug text-foreground/85">Every score is a published formula over published data. No black box.</p>
          <Link href="/about/methodology/" className="mt-1 inline-block text-[12px] text-gold hover:underline">Read the formulas →</Link>
        </div>
        <div className="lg:col-span-2">
          <p className="eyebrow uppercase">Data sources</p>
          <p className="mt-1 text-[13px] leading-snug text-foreground/85">{SOURCES.join(" · ")}</p>
        </div>
        <div>
          <p className="eyebrow uppercase">Update frequency</p>
          <p className="mt-1 text-[13px] leading-snug text-foreground/85">Tape every 30 s in the browser. {datasets} datasets rebuilt about every 30 min on weekdays.</p>
          <p className="mt-1 text-[12px] text-muted-foreground">Last data run: <span className="font-mono text-foreground">{etStamp(generatedAt)}</span></p>
        </div>
        <div>
          <p className="eyebrow uppercase">Track record</p>
          {track.hitRate != null ? (
            <p className="mt-1 text-[13px] leading-snug text-foreground/85">
              {Math.round(track.hitRate * 100)}% of {track.resolved} directional ratings were right 5 sessions later (since {track.since}).
            </p>
          ) : (
            <p className="mt-1 text-[13px] leading-snug text-foreground/85">
              Ratings logged daily since {track.since ?? "the next data run"} ({track.sessions} session{track.sessions === 1 ? "" : "s"}). A hit rate is published after {track.minimum} calls resolve; until then there is no accuracy claim.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
