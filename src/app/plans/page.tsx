import type { Metadata } from "next";
import Link from "next/link";
import { Pricing } from "@/components/account/pricing";
import { ModuleFrame } from "@/components/module-frame";
import { FREE_AI_DAILY, PRICE, TRIAL_DAYS } from "@/lib/account/plans";

export const metadata: Metadata = {
  title: "Plans and pricing: Free and Pro",
  description: `TradeHax AI is free to use. Pro adds the live alert tape, Smart Money Score filters, the dealer hedging simulator, unlimited AI Analyst and no ads for $${PRICE.month}/month or $${PRICE.year}/year, with a ${TRIAL_DAYS}-day free trial. Cancel online anytime.`,
};

const FAQ = [
  ["When am I charged?", `Not today. Your card is charged $${PRICE.month} (monthly) or $${PRICE.year} (annual) when the ${TRIAL_DAYS}-day trial ends, then on each renewal until you cancel. The exact date is shown before you confirm, on the Stripe checkout page and on your account page.`],
  ["How do I cancel?", "Open your account page and press Manage billing, then Cancel. It takes about ten seconds, there is no call or email needed, and you keep Pro until the end of the period you already paid for (or the end of the trial, with no charge)."],
  ["Will I get a reminder before the trial ends?", "Yes. Stripe emails a trial reminder with a cancel link, and your account page always shows the date your trial ends and what will be charged."],
  ["Do you offer refunds?", "Cancel during the trial and you pay nothing. If you forget and are charged, email us within 7 days of the charge and we refund it in full (once every 12 months). Annual plans can be refunded within 14 days. Details are in the refund policy."],
  ["Is the data real-time?", "No. Quotes and the options tape are delayed about 15 minutes on both plans, and every panel shows its source and timestamp. Pro streams the delayed tape continuously; Free updates with each data run."],
  ["Is this investment advice?", "No. TradeHax AI describes public market data with rules and AI summaries. Nothing on the site is a recommendation to buy or sell anything."],
  ["What stays free?", `News, ticker pages, Market Pulse, the daily outlook, alerts from each data run with their scores, gamma levels, your watchlist and journal, and ${FREE_AI_DAILY} AI answers a day. No account needed.`],
  ["How do I sign in on another device?", "After checkout you are signed in automatically. On your account page, Sign in on another device creates a one-time link you can open on your phone or another browser."],
] as const;

export default function Page() {
  return (
    <ModuleFrame title="Plans and pricing" lede={`Use TradeHax AI free, or go Pro for the live desk. Every Pro plan starts with a ${TRIAL_DAYS}-day free trial, and you can cancel online in one click.`}>
      <Pricing />
      <section className="surface p-5 md:p-6">
        <h2 className="section-title mb-4">Straight answers</h2>
        <dl className="grid gap-5 text-[14px] leading-relaxed md:grid-cols-2">
          {FAQ.map(([q, a]) => (
            <div key={q}><dt className="font-semibold">{q}</dt><dd className="mt-1 text-muted-foreground">{a}</dd></div>
          ))}
        </dl>
        <p className="mt-5 text-[12.5px] text-muted-foreground">Read the <Link href="/legal/terms/" className="underline">Terms of Service</Link>, <Link href="/legal/refunds/" className="underline">Refund &amp; cancellation policy</Link>, <Link href="/legal/privacy/" className="underline">Privacy Policy</Link> and <Link href="/legal/disclaimer/" className="underline">investment disclaimer</Link>.</p>
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
          }),
        }}
      />
    </ModuleFrame>
  );
}
