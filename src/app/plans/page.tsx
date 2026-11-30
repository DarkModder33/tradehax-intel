import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { ModuleFrame } from "@/components/module-frame";

export const metadata: Metadata = { title: "Plans: free during beta", description: "TradeHax AI is free during beta. No card, no account, no trial clock." };

const INCLUDED = [
  "Smart money alerts with the 0-100 score and reason checklist",
  "Sweeps, blocks, off-exchange prints, insider and Congress trades",
  "Gamma map, gamma flip and the dealer hedging simulator",
  "Market Pulse, daily outlook and the six-factor ticker rating",
  "A page for every covered ticker, plus the news desk",
  "AI Analyst chat over the site's data (fair-use rate limit)",
  "Watchlist, trade journal and home screen saved on your device",
  "Telegram alert channel",
];

export default function Page() {
  return (
    <ModuleFrame title="Free during beta" lede="Everything on TradeHax AI is free while we build. No card, no account, no trial clock.">
      <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
        <section className="surface accent-top p-5 md:p-6">
          <p className="pill pill-gold">Beta</p>
          <h2 className="display mt-3 text-[30px] md:text-[36px]">Free</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">Every feature, for everyone, during the beta.</p>
          <ul className="mt-5 grid gap-2.5 text-[14px]">
            {INCLUDED.map((item) => (
              <li key={item} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-bullish" />{item}</li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/#my-desk" className="btn-primary h-11 px-5">Start free</Link>
            <Link href="/alerts/" className="btn-ghost h-11 px-5">View live flow</Link>
          </div>
        </section>
        <section className="surface p-5 md:p-6 text-[14px] leading-relaxed">
          <h2 className="section-title mb-3">Straight answers</h2>
          <dl className="grid gap-4">
            <div><dt className="font-semibold">Do I need an account?</dt><dd className="text-muted-foreground">No. Your watchlist and journal stay in your browser.</dd></div>
            <div><dt className="font-semibold">Will there be paid plans?</dt><dd className="text-muted-foreground">Maybe, after the beta. Nothing is priced today and there is no waitlist. If paid tiers come, they will be announced on this page first.</dd></div>
            <div><dt className="font-semibold">How is it free?</dt><dd className="text-muted-foreground">The data is public or delayed, the site is static, and the AI runs on a free tier. News pages may show clearly labeled ads.</dd></div>
            <div><dt className="font-semibold">Is the data real-time?</dt><dd className="text-muted-foreground">Delayed about 15 minutes. Every widget shows its source and timestamp. <Link className="underline" href="/about/methodology/">Methodology</Link></dd></div>
          </dl>
        </section>
      </div>
    </ModuleFrame>
  );
}
