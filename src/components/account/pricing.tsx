"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Minus, ShieldCheck } from "lucide-react";
import { annualSaving, chargeLine, COMPARE, FREE_AI_DAILY, PRICE, PRO_FEATURES, TRIAL_DAYS, type Feature, type Interval } from "@/lib/account/plans";
import { getConfig, startCheckout, type BillingConfig } from "@/lib/account/store";
import { cn } from "@/lib/utils";
import { useAccount } from "./use-plan";

const PRO_LIST: Feature[] = ["live-tape", "score-filters", "gamma-simulator", "ai-unlimited", "watch-notify", "ad-free"];

function Cell({ value }: { value: string | boolean }) {
  if (value === true) return <Check className="mx-auto size-4 text-bullish" aria-label="Included" />;
  if (value === false) return <Minus className="mx-auto size-4 text-muted-foreground" aria-label="Not included" />;
  return <span className="text-[11.5px] leading-snug md:text-[12.5px]">{value}</span>;
}

export function Pricing() {
  const { plan, account } = useAccount();
  const [interval, setPeriod] = useState<Interval>("year");
  const [config, setConfig] = useState<BillingConfig | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ canceled: boolean; feature: Feature | null }>({ canceled: false, feature: null });
  const saving = annualSaving();

  useEffect(() => {
    let live = true;
    void getConfig().then((value) => live && setConfig(value));
    const params = new URLSearchParams(window.location.search);
    const f = params.get("f") as Feature | null;
    const timer = window.setTimeout(() => setNotice({ canceled: params.get("canceled") === "1", feature: f && f in PRO_FEATURES ? f : null }), 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, []);

  const trial = !account?.trialUsed;
  const ready = Boolean(config?.billing);
  const go = async () => {
    setBusy(true);
    setError(null);
    const result = await startCheckout(interval);
    if (result.url) {
      window.location.assign(result.url);
      return;
    }
    setBusy(false);
    setError(result.status === 409 ? "You already have Pro. Manage it from your account." : result.error ?? "Checkout did not open. Try again.");
  };

  return (
    <div className="grid gap-6">
      {notice.canceled ? <p className="surface border-l-2 border-l-gold px-4 py-3 text-[13.5px]">Checkout canceled. Nothing was charged and no trial started.</p> : null}
      {notice.feature ? <p className="surface px-4 py-3 text-[13.5px]"><b>{PRO_FEATURES[notice.feature].title}</b> is part of Pro. {PRO_FEATURES[notice.feature].pitch}</p> : null}

      <div className="flex justify-center">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {(["month", "year"] as const).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={interval === value} onClick={() => setPeriod(value)} className={cn("h-9 rounded-lg px-4 text-[13.5px] font-medium transition-colors", interval === value ? "bg-gold text-[#111]" : "text-muted-foreground hover:text-foreground")}>
              {value === "month" ? "Monthly" : <>Annual <span className={cn("ml-1 text-[11px]", interval === value ? "text-[#111]/70" : "text-bullish")}>save {saving.percent}%</span></>}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.25fr_0.9fr]">
        <section className="surface flex flex-col p-5 md:p-6">
          <h2 className="text-[15px] font-semibold text-muted-foreground">Free</h2>
          <p className="display mt-2 text-[40px] leading-none">$0</p>
          <p className="mt-2 text-[13.5px] text-muted-foreground">News, ticker pages, alerts from each data run, gamma levels and {FREE_AI_DAILY} AI answers a day. No account needed.</p>
          <ul className="mt-4 grid gap-2 text-[13.5px]">
            {["Market news and AI Takeaways", "Smart money alerts with scores", "Gamma map and flip levels", `${FREE_AI_DAILY} AI Analyst answers a day`, "Watchlist and journal on your device"].map((item) => (
              <li key={item} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-bullish" />{item}</li>
            ))}
          </ul>
          <div className="mt-auto pt-6"><Link href="/alerts/" className="btn-ghost h-11 w-full px-5">Use it free</Link></div>
        </section>

        <section className="surface accent-top order-first flex flex-col p-5 ring-1 ring-gold/40 md:p-6 lg:order-none" aria-labelledby="pro-title">
          <div className="flex items-center justify-between gap-2">
            <h2 id="pro-title" className="text-[15px] font-semibold text-gold">Pro</h2>
            <span className="pill pill-gold">{TRIAL_DAYS}-day free trial</span>
          </div>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="display text-[44px] leading-none">${interval === "year" ? PRICE.year : PRICE.month}</span>
            <span className="text-[14px] text-muted-foreground">/{interval === "year" ? "year" : "month"}</span>
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">{interval === "year" ? `$${saving.perMonth}/mo billed yearly. $${saving.dollars} less than monthly.` : `Or $${PRICE.year}/year and save $${saving.dollars}.`}</p>
          <ul className="mt-4 grid gap-2.5 text-[13.5px]">
            {PRO_LIST.map((feature) => (
              <li key={feature} className={cn("flex gap-2", notice.feature === feature && "text-gold")}><Check className="mt-0.5 size-4 shrink-0 text-gold" /><span><b className="font-semibold">{PRO_FEATURES[feature].title}.</b> <span className="text-muted-foreground">{PRO_FEATURES[feature].pitch}</span></span></li>
            ))}
          </ul>
          <div className="mt-auto pt-6">
            {plan === "pro" ? (
              <Link href="/account/" className="btn-primary h-12 w-full px-5 text-[15px]">You have Pro: manage your plan</Link>
            ) : (
              <>
                <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[12.5px] leading-relaxed" data-testid="trial-terms">
                  <p className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-bullish" /><span>{trial ? chargeLine(interval) : `Your trial was already used, so you'll be charged $${PRICE[interval]} today, then every ${interval} until you cancel.`} A card is required to start. Cancel online in one click from your account before the trial ends and you pay nothing.</span></p>
                </div>
                <button type="button" onClick={() => void go()} disabled={!ready || busy} className="btn-primary h-12 w-full px-5 text-[15px] disabled:cursor-not-allowed disabled:opacity-50" data-cta="checkout">
                  {config === undefined ? "Loading…" : !ready ? "Checkout opens soon" : busy ? "Opening secure checkout…" : trial ? `Start ${TRIAL_DAYS}-day free trial` : `Subscribe for $${PRICE[interval]}`}
                </button>
                {config !== undefined && !ready ? <p className="mt-2 text-center text-[12px] text-muted-foreground">Pro checkout is being switched on. Everything free stays free in the meantime.</p> : null}
                {error ? <p className="mt-2 text-center text-[12.5px] text-bearish" role="alert">{error}</p> : null}
                <p className="mt-2 text-center text-[11.5px] text-muted-foreground">Payments by Stripe. By starting you agree to the <Link href="/legal/terms/" className="underline">Terms</Link> and <Link href="/legal/refunds/" className="underline">Refund &amp; cancellation policy</Link>. Not investment advice.</p>
              </>
            )}
          </div>
        </section>

        <section className="surface flex flex-col p-5 opacity-90 md:p-6">
          <div className="flex items-center justify-between gap-2"><h2 className="text-[15px] font-semibold text-muted-foreground">Elite</h2><span className="pill">Coming soon</span></div>
          <p className="mt-2 text-[13.5px] text-muted-foreground">For desks and builders: API access, webhooks to Discord or your own systems, and SMS alerts.</p>
          <p className="mt-3 text-[12.5px] text-muted-foreground">Not for sale yet. No waitlist, no pre-orders. It will be announced here first.</p>
        </section>
      </div>

      <section className="surface overflow-x-auto p-3 md:p-5">
        <h2 className="section-title mb-3">Free vs Pro, line by line</h2>
        <table className="w-full text-left text-[12.5px] md:text-[13px]">
          <thead className="text-muted-foreground"><tr><th className="py-2 font-medium">Feature</th><th className="w-[5.5rem] py-2 text-center font-medium md:w-40">Free</th><th className="w-[5.5rem] py-2 text-center font-medium text-gold md:w-44">Pro</th></tr></thead>
          <tbody>
            {COMPARE.map((row) => (
              <tr key={row.label} className="border-t border-white/[0.06]"><td className="py-2.5 pr-3">{row.label}</td><td className="px-1 py-2.5 text-center"><Cell value={row.free} /></td><td className="px-1 py-2.5 text-center"><Cell value={row.pro} /></td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[12px] text-muted-foreground">Options and stock prices are delayed about 15 minutes on both plans; Pro is faster because it streams the tape instead of waiting for the next data run, not because the source is real-time. <Link href="/about/methodology/" className="underline">Methodology</Link></p>
      </section>
    </div>
  );
}
