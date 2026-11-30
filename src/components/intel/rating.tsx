import type { Rating } from "@/lib/intel/rating";
import { cn } from "@/lib/utils";
import { formatDigits } from "@/lib/format";

export function ratingTone(label: Rating["label"]) {
  if (label === "Bullish" || label === "Leaning bullish") return "text-bullish";
  if (label === "Bearish" || label === "Leaning bearish") return "text-bearish";
  return "text-gold";
}

export function RatingBadge({ rating, size = "md" }: { rating: Pick<Rating, "rating" | "label">; size?: "sm" | "md" | "lg" }) {
  if (rating.rating == null) return <span className="pill text-muted-foreground">Not enough data</span>;
  return (
    <span className={cn("inline-flex items-baseline gap-1.5", ratingTone(rating.label))}>
      <span className={cn("font-mono font-semibold tabular-nums", size === "lg" ? "text-4xl" : size === "md" ? "text-xl" : "text-sm")}>{formatDigits(rating.rating, 1)}</span>
      <span className={cn("text-muted-foreground", size === "lg" ? "text-base" : "text-[11px]")}>/10</span>
      <span className={cn("font-semibold", size === "lg" ? "text-lg" : "text-[12px]")}>{rating.label}</span>
    </span>
  );
}

/** "AI Takeaways": bullish and bearish factors and the overall rating, each with its numbers. */
export function Takeaways({ rating, title = "AI Takeaways", context, asOf }: { rating: Rating; title?: string; context?: string; asOf?: string | null }) {
  return (
    <section className="surface-glass accent-top p-4 md:p-5" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <RatingBadge rating={rating} />
      </div>
      {context ? <p className="mt-1 text-[12px] text-muted-foreground">{context}</p> : null}
      {rating.rating == null ? (
        <p className="mt-3 text-[13px] text-muted-foreground">Fewer than three inputs are on file for this name, so no rating is given.</p>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-bullish uppercase">Bullish factors</p>
            {rating.bullish.length ? (
              <ul className="grid gap-1.5">
                {rating.bullish.map((factor) => (
                  <li key={factor.label} className="text-[13px] leading-snug"><span className="font-medium">{factor.label}.</span> <span className="text-foreground/80">{factor.reason}</span></li>
                ))}
              </ul>
            ) : <p className="text-[13px] text-muted-foreground">None of the inputs lean bullish.</p>}
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-bearish uppercase">Bearish factors</p>
            {rating.bearish.length ? (
              <ul className="grid gap-1.5">
                {rating.bearish.map((factor) => (
                  <li key={factor.label} className="text-[13px] leading-snug"><span className="font-medium">{factor.label}.</span> <span className="text-foreground/80">{factor.reason}</span></li>
                ))}
              </ul>
            ) : <p className="text-[13px] text-muted-foreground">None of the inputs lean bearish.</p>}
          </div>
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        Rating = 5 + 5 × weighted average of factor scores (trend 25%, momentum 20%, options premium 20%, dealer gamma 15%, large prints 10%, filings 10%; missing inputs drop out).
        {asOf ? ` Data as of ${asOf}.` : ""} Rule-based, not a forecast or advice. <a href="/about/methodology/#rating" className="underline underline-offset-2 hover:text-foreground">Methodology</a>
      </p>
    </section>
  );
}
