import Link from "next/link";

/** The TradeHax AI mark: a gold tile with an H whose crossbar breaks out as a rising arrow. */
export function BrandMark({ className = "size-7", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id="th-mark-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F5D27A" />
          <stop offset="1" stopColor="#D19A2E" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#th-mark-gold)" />
      <path d="M19 15v34" stroke="#0B0D12" strokeWidth="7" strokeLinecap="round" />
      <path d="M45 31v18" stroke="#0B0D12" strokeWidth="7" strokeLinecap="round" />
      <path d="M19 39 L29 32 L35 36 L47 21" fill="none" stroke="#0B0D12" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M39 18.5 L49.5 17 L48 27.5" fill="none" stroke="#0B0D12" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Wordmark: "TradeHax" in the text colour plus a gold "AI". Works on dark and light grounds. */
export function Wordmark({ className = "text-[15px]" }: { className?: string }) {
  return (
    <span className={`font-bold tracking-[-0.02em] ${className}`}>
      TradeHax<span className="ml-[0.22em] text-gold">AI</span>
    </span>
  );
}

export function BrandLink({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="TradeHax AI home">
      <BrandMark className={size === "lg" ? "size-9" : "size-7"} />
      <Wordmark className={size === "lg" ? "text-[19px]" : "text-[15px]"} />
    </Link>
  );
}

/** Byline used at the top of every news article. */
export function DeskByline({ published }: { published: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark className="size-8" />
      <div className="leading-tight">
        <p className="text-[13px] font-semibold">TradeHax AI Desk</p>
        <p className="text-[11px] text-muted-foreground">{published}</p>
      </div>
    </div>
  );
}
