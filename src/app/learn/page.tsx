import type { Metadata } from "next";
import Link from "next/link";
import { ModuleFrame } from "@/components/module-frame";

export const metadata: Metadata = {
  title: "Learn options flow, gamma and dark pools in plain English",
  description: "Free guides: what sweeps and blocks are, how dealer gamma moves markets, what dark pool prints mean and how to read a smart money alert.",
};

const LESSONS: { id: string; title: string; minutes: number; body: string[]; try: { href: string; label: string } }[] = [
  {
    id: "flow",
    title: "Options flow: following the big orders",
    minutes: 3,
    body: [
      "Every option trade prints to the tape with a price, a size and where it filled. Most are small. Flow tools filter for the few that are large, aggressive or unusual for that ticker, because size and urgency hint at conviction.",
      "Side matters more than size. A call bought at the ask means the buyer paid up; a call sold at the bid means someone wanted out. Mid-market fills say little about direction.",
      "Flow is not a signal by itself. Large prints are often hedges, spreads or rolls. Treat them as a reason to look, not a reason to trade.",
    ],
    try: { href: "/alerts/?type=sweep,block&sort=score", label: "See today's highest-scoring prints" },
  },
  {
    id: "sweeps",
    title: "Sweeps vs blocks",
    minutes: 2,
    body: [
      "A sweep is one order split across several exchanges to fill immediately at the best available prices. It signals urgency: the trader cared more about speed than price.",
      "A block is a single large print, often negotiated. Blocks can be institutions repositioning, and are more often part of a hedge or a spread.",
    ],
    try: { href: "/alerts/?type=sweep", label: "Filter to sweeps" },
  },
  {
    id: "gamma",
    title: "Dealer gamma: why some days are calm and others run",
    minutes: 4,
    body: [
      "Market makers who sell options hedge by trading the stock. Gamma measures how fast that hedge has to change as price moves.",
      "When dealers are long gamma (spot above the gamma flip), they sell rallies and buy dips to stay hedged. That tends to pin price and shrink ranges.",
      "When dealers are short gamma (below the flip), they must buy as price rises and sell as it falls. That can make moves faster and ranges wider.",
      "Call walls and put walls are strikes with the most gamma. Price often stalls near them, though nothing forces it to.",
    ],
    try: { href: "/gex/", label: "Open the gamma map and the hedging simulator" },
  },
  {
    id: "darkpool",
    title: "Dark pools and off-exchange prints",
    minutes: 2,
    body: [
      "About 40% of US stock volume trades off the lit exchanges, in dark pools and with wholesalers. These prints are reported with a delay and with no buy or sell side.",
      "Because the side is unknown, a big dark pool print is not bullish or bearish by itself. It shows where size changed hands, which can become a reference level.",
    ],
    try: { href: "/alerts/?type=darkpool", label: "See large off-exchange prints" },
  },
  {
    id: "score",
    title: "Reading a Smart Money alert",
    minutes: 2,
    body: [
      "Each sweep and block gets a 0-100 Smart Money Score from six checks: aggressive side, premium size, days to expiry, size versus that ticker's normal, repeat prints and whether it swept.",
      "The checklist on each card shows exactly which checks passed. A 90 with repeat flow and short-dated calls at the ask is a very different print from a 40 mid-market block.",
    ],
    try: { href: "/about/methodology/#smart-money", label: "The exact scoring rules" },
  },
  {
    id: "iv",
    title: "Implied volatility and the expected move",
    minutes: 3,
    body: [
      "Implied volatility (IV) is the move the options market is pricing. The at-the-money straddle approximates the expected move to an expiry.",
      "Before earnings, compare the implied move to how far the stock has actually moved after past reports. Our earnings pages show both.",
    ],
    try: { href: "/earnings/", label: "Implied vs actual earnings moves" },
  },
  {
    id: "risk",
    title: "Risk first",
    minutes: 2,
    body: [
      "Options can lose 100% of their value quickly, and short options can lose more than you put in. Size every trade so one loss does not matter.",
      "Keep a journal. Tag the setup, log the exit, and after 20 trades look at which setups actually pay. Most traders find one or two that do and several that do not.",
    ],
    try: { href: "/journal/", label: "Open the free trade journal" },
  },
];

export default function Page() {
  return (
    <ModuleFrame title="Learn" lede="Short, plain-English guides to the tools on this site. Each ends with a live example.">
      <nav aria-label="Lessons" className="flex flex-wrap gap-1.5 text-[12px]">
        {LESSONS.map((lesson) => <a key={lesson.id} href={`#${lesson.id}`} className="chip h-8">{lesson.title.split(":")[0]}</a>)}
      </nav>
      <div className="grid max-w-3xl gap-4">
        {LESSONS.map((lesson, index) => (
          <article key={lesson.id} id={lesson.id} className="surface scroll-mt-20 p-4 md:p-5">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Lesson {index + 1} · {lesson.minutes} min</p>
            <h2 className="mt-1 text-[19px] font-bold md:text-[21px]">{lesson.title}</h2>
            <div className="mt-2 grid gap-2 text-[14.5px] leading-relaxed text-foreground/90">{lesson.body.map((paragraph) => <p key={paragraph.slice(0, 32)}>{paragraph}</p>)}</div>
            <Link href={lesson.try.href} className="mt-3 inline-block text-[13px] font-semibold text-gold hover:underline">{lesson.try.label} →</Link>
          </article>
        ))}
      </div>
      <p className="text-[12px] text-muted-foreground">Education only, not investment advice.</p>
    </ModuleFrame>
  );
}
