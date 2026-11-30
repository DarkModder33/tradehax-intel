import Link from "next/link";
import type { Pulse } from "@/lib/intel/pulse";
import { cn } from "@/lib/utils";
import { formatDigits } from "@/lib/format";

export function scoreTone(score: number | null) {
  if (score == null) return "text-muted-foreground";
  if (score >= 60) return "text-bullish";
  if (score <= 40) return "text-bearish";
  return "text-gold";
}

/** Semicircle gauge, 0-100. Pure SVG so it renders in the static export. */
export function Gauge({ score, size = 168 }: { score: number | null; size?: number }) {
  const value = score ?? 0;
  const angle = Math.PI * (1 - value / 100);
  const r = 70;
  const cx = 80;
  const cy = 80;
  const x = cx + r * Math.cos(angle);
  const y = cy - r * Math.sin(angle);
  const color = score == null ? "#6b7280" : value >= 60 ? "#3ddc97" : value <= 40 ? "#ff6b5a" : "#e6b84a";
  return (
    <svg viewBox="0 0 160 92" width={size} height={(size * 92) / 160} role="img" aria-label={score == null ? "Score unavailable" : `Score ${score} of 100`}>
      <defs>
        <linearGradient id="gauge-track" x1="0" x2="1">
          <stop offset="0" stopColor="#ff6b5a" stopOpacity="0.35" />
          <stop offset="0.5" stopColor="#e6b84a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#3ddc97" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <path d="M10 80 A70 70 0 0 1 150 80" fill="none" stroke="url(#gauge-track)" strokeWidth="12" strokeLinecap="round" />
      {score != null ? <path d={`M10 80 A70 70 0 0 1 ${formatDigits(x, 2)} ${formatDigits(y, 2)}`} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" /> : null}
      {score != null ? <circle cx={x} cy={y} r="7" fill="#0b0d12" stroke={color} strokeWidth="3" /> : null}
    </svg>
  );
}

export function PulseCard({ pulse, compact = false, href = "/tide/" }: { pulse: Pulse; compact?: boolean; href?: string }) {
  return (
    <section aria-labelledby="pulse-title" className="surface-glass accent-top p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="pulse-title" className="eyebrow uppercase">Today&apos;s Market Pulse</h2>
        <Link href={href} className="text-[11px] text-muted-foreground hover:text-foreground">How it works →</Link>
      </div>
      <div className="mt-2 flex items-center gap-4">
        <div className="relative shrink-0">
          <Gauge score={pulse.score} size={compact ? 132 : 168} />
          <div className="absolute inset-x-0 bottom-0 text-center">
            <span className={cn("kpi-value text-[30px]", scoreTone(pulse.score))}>{pulse.score ?? "—"}</span>
            <span className="text-xs text-muted-foreground">/100</span>
          </div>
        </div>
        <div className="min-w-0">
          <p className={cn("text-lg font-semibold", scoreTone(pulse.score))}>{pulse.label}</p>
          <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">Average of {pulse.components.filter((c) => c.score != null).length} scored inputs from the latest data run. Not a forecast.</p>
        </div>
      </div>
      <ul className="mt-4 grid gap-2">
        {pulse.components.map((component) => (
          <li key={component.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.25rem] items-center gap-2 text-[12px]">
            <span className="truncate text-muted-foreground">{component.label}</span>
            <span className="h-1.5 rounded-full bg-white/[0.07]">
              {component.score != null ? (
                <span className={cn("block h-1.5 rounded-full", component.score >= 60 ? "bg-bullish" : component.score <= 40 ? "bg-bearish" : "bg-gold")} style={{ width: `${Math.max(3, component.score)}%` }} />
              ) : null}
            </span>
            <span className={cn("text-right font-mono tabular-nums", scoreTone(component.score))}>{component.score ?? "n/s"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Full breakdown with readings, formulas and sources (Tide page, methodology). */
export function PulseBreakdown({ pulse }: { pulse: Pulse }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {pulse.components.map((component) => (
        <article key={component.key} className="surface p-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">{component.label}</h3>
            <span className={cn("kpi-value text-lg", scoreTone(component.score))}>{component.score ?? "not scored"}</span>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/85">{component.reading}</p>
          <p className="mt-2 text-[11.5px] text-muted-foreground"><span className="font-medium text-foreground/70">Formula:</span> {component.formula}</p>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground"><span className="font-medium text-foreground/70">Source:</span> {component.source}</p>
        </article>
      ))}
    </div>
  );
}
