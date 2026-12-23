"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CreditCard, Laptop, LogOut, Mail, Sparkles } from "lucide-react";
import { PRICE, TRIAL_DAYS } from "@/lib/account/plans";
import { claimCheckout, deviceLink, getConfig, loginPassword, openPortal, redeemLink, requestEmailLink, signOutEverywhere, signOutLocal, type BillingConfig } from "@/lib/account/store";
import { SchwabTrading } from "./schwab-trading";
import { useAccount } from "./use-plan";

const day = (sec?: number | null) => (sec ? new Date(sec * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "n/a");

const STATUS: Record<string, string> = {
  trialing: "Free trial",
  active: "Active",
  past_due: "Payment failed, retrying",
  canceled: "Canceled",
  unpaid: "Unpaid",
  incomplete: "Incomplete",
  incomplete_expired: "Expired",
  paused: "Paused",
};

export function AccountView() {
  const { account, plan, loading } = useAccount();
  const [config, setConfig] = useState<BillingConfig | null>(null);
  const [flash, setFlash] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const handled = useRef(false);

  useEffect(() => {
    void getConfig().then(setConfig);
    if (handled.current) return;
    handled.current = true;
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    const login = params.get("login");
    const schwab = params.get("schwab");
    if (schwab) {
      window.history.replaceState(null, "", "/account/");
      const message = schwab === "connected"
        ? { tone: "ok" as const, text: "Schwab account connected. Account data remains private to your signed-in TradeHax account." }
        : { tone: "bad" as const, text: "Schwab authorization did not complete. Verify Trader API approval and the registered callback URL, then try again." };
      const statusTimer = window.setTimeout(() => setFlash(message), 0);
      if (!checkout && !login) return () => window.clearTimeout(statusTimer);
    }
    if (!checkout && !login) return;
    // Drop the one-time value from the address bar and history right away.
    window.history.replaceState(null, "", "/account/");
    const timer = window.setTimeout(() => {
      setBusy("signin");
      const run = checkout ? claimCheckout(checkout) : redeemLink(login as string);
      void run.then((result) => {
        setBusy(null);
        setFlash(result.error ? { tone: "bad", text: result.error } : { tone: "ok", text: checkout ? "Welcome to Pro. Your trial is active and you're signed in on this device." : "Signed in." });
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const signedIn = Boolean(account?.signedIn);
  const portal = async () => {
    setBusy("portal");
    const result = await openPortal();
    if (result.url) return window.location.assign(result.url);
    setBusy(null);
    setFlash({ tone: "bad", text: result.error ?? "Billing did not open." });
  };

  const makeLink = async () => {
    setBusy("link");
    const result = await deviceLink();
    setBusy(null);
    if (result.url) setLink(result.url);
    else setFlash({ tone: "bad", text: result.error ?? "Could not create a link." });
  };

  const sendEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy("email");
    const result = await requestEmailLink(email);
    setBusy(null);
    setFlash(result.ok ? { tone: "ok", text: "If that email has a TradeHax Pro membership, a sign-in link is on its way. It works once and expires in 15 minutes." } : { tone: "bad", text: result.error ?? "Could not send a link." });
  };

  const doPasswordLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy("password");
    const result = await loginPassword(email, password);
    setBusy(null);
    setFlash(result.error ? { tone: "bad", text: result.error } : { tone: "ok", text: "Signed in." });
  };

  return (
    <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
      {flash ? <p role="status" className={`surface col-span-full border-l-2 px-4 py-3 text-[13.5px] ${flash.tone === "ok" ? "border-l-bullish" : "border-l-bearish"}`}>{flash.text}</p> : null}
      {busy === "signin" || (loading && !account) ? <p className="surface col-span-full px-4 py-3 text-[13.5px] text-muted-foreground">Checking your membership…</p> : null}

      {signedIn ? (
        <>
          <section className="surface accent-top p-5 md:p-6" data-testid="account-status">
            <p className="eyebrow uppercase">Your plan</p>
            <h2 className="display mt-2 flex items-center gap-2 text-[30px]">{plan === "pro" ? <><Sparkles className="size-6 text-gold" />Pro</> : "Free"}</h2>
            {account?.email ? <p className="mt-1 text-[13px] text-muted-foreground">{account.email}</p> : null}
            <dl className="mt-4 grid gap-2 text-[14px]">
              {account?.status ? <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Status</dt><dd>{STATUS[account.status] ?? account.status}{account.cancelAtPeriodEnd ? " (cancels at period end)" : ""}</dd></div> : null}
              {account?.interval ? <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Billing</dt><dd>{account.interval === "year" ? `$${PRICE.year} per year` : `$${PRICE.month} per month`}</dd></div> : null}
              {account?.trialEnd ? <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Trial ends</dt><dd>{day(account.trialEnd)}</dd></div> : null}
              {account?.periodEnd && plan === "pro" ? <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{account.cancelAtPeriodEnd ? "Pro ends" : account.trialEnd ? "First charge" : "Renews"}</dt><dd>{day(account.cancelAtPeriodEnd ? account.periodEnd : account.trialEnd ?? account.periodEnd)}</dd></div> : null}
            </dl>
            {account?.status === "trialing" && !account.cancelAtPeriodEnd ? (
              <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[13px] leading-relaxed">Your card will be charged {account.interval === "year" ? `$${PRICE.year}` : `$${PRICE.month}`} on {day(account.trialEnd)} unless you cancel before then. Canceling during the trial costs nothing.</p>
            ) : null}
            {account?.paymentFailed ? <p className="mt-4 rounded-xl border border-bearish/40 bg-bearish/10 p-3 text-[13px]">Your last payment failed. Stripe will retry; update your card in Manage billing to keep Pro.</p> : null}
            <div className="mt-5 flex flex-wrap gap-2">
              {account?.hasBilling ? (
                <button type="button" onClick={() => void portal()} disabled={busy === "portal"} className="btn-primary h-11 px-5" data-cta="portal"><CreditCard className="mr-1.5 size-4" />{busy === "portal" ? "Opening…" : "Manage billing or cancel"}</button>
              ) : null}
              {plan !== "pro" ? <Link href="/plans/" className="btn-primary h-11 px-5">See Pro</Link> : null}
            </div>
            <p className="mt-3 text-[12px] text-muted-foreground">Manage billing opens Stripe&apos;s secure portal: cancel in one click, switch monthly/annual, update your card or download invoices.</p>
          </section>
          <section className="surface grid content-start gap-4 p-5 md:p-6 text-[14px]">
            <div>
              <h2 className="section-title flex items-center gap-2"><Laptop className="size-4" />Sign in on another device</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">Creates a one-time link that works for 15 minutes. Open it on your phone or another browser.</p>
              {link ? (
                <div className="mt-2 grid gap-2">
                  <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} className="h-10 w-full rounded-lg border border-white/10 bg-white/[0.03] px-2 font-mono text-[12px]" aria-label="One-time sign-in link" />
                  <button type="button" className="btn-ghost h-9 px-3 text-[13px]" onClick={() => void navigator.clipboard?.writeText(link)}>Copy link</button>
                </div>
              ) : (
                <button type="button" onClick={() => void makeLink()} disabled={busy === "link"} className="btn-ghost mt-2 h-10 px-4 text-[13px]">{busy === "link" ? "Creating…" : "Create sign-in link"}</button>
              )}
            </div>
            <div>
              <h2 className="section-title flex items-center gap-2"><LogOut className="size-4" />Sign out</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={signOutLocal} className="btn-ghost h-10 px-4 text-[13px]">Sign out on this device</button>
                <button type="button" onClick={() => void signOutEverywhere()} className="btn-ghost h-10 px-4 text-[13px]">Sign out everywhere</button>
              </div>
              <p className="mt-2 text-[12px] text-muted-foreground">Signing out doesn&apos;t cancel Pro. To cancel, use Manage billing.</p>
            </div>
          </section>
          <SchwabTrading />
        </>
      ) : busy !== "signin" ? (
        <>
          <section className="surface p-5 md:p-6 text-[14px]" data-testid="account-signed-out">
            <h2 className="section-title">You&apos;re using TradeHax AI free</h2>
            <p className="mt-2 text-muted-foreground">No account is needed for the free plan. Pro members are signed in automatically after checkout.</p>
            <div className="mt-4 flex flex-wrap gap-2"><Link href="/plans/" className="btn-primary h-11 px-5">Try Pro free for {TRIAL_DAYS} days</Link></div>
          </section>
          <section className="surface p-5 md:p-6 text-[14px]">
            <h2 className="section-title">Already a Pro member?</h2>
            {config?.passwordLogin !== false ? (
              <form onSubmit={(event) => void doPasswordLogin(event)} className="mt-3 grid gap-2">
                <label className="text-[13px] text-muted-foreground" htmlFor="login-email">Email</label>
                <input id="login-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-10 w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[16px] md:text-[14px]" autoComplete="username" />
                <label className="text-[13px] text-muted-foreground" htmlFor="login-password">Password</label>
                <input id="login-password" type="password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" className="h-10 w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[16px] md:text-[14px]" autoComplete="current-password" />
                <button type="submit" disabled={busy === "password"} className="btn-primary mt-1 h-11 px-5">{busy === "password" ? "Signing in…" : "Sign in"}</button>
              </form>
            ) : null}
            {config?.emailLogin ? (
              <form onSubmit={(event) => void sendEmail(event)} className="mt-4 grid gap-2">
                <label className="text-[13px] text-muted-foreground" htmlFor="magic-email">Or email a one-time sign-in link</label>
                <div className="flex gap-2">
                  <input id="magic-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[16px] md:text-[14px]" />
                  <button type="submit" disabled={busy === "email"} className="btn-ghost h-10 px-4 text-[13px]"><Mail className="mr-1.5 size-4" />Send</button>
                </div>
              </form>
            ) : null}
            <p className="mt-3 text-[12.5px] text-muted-foreground">
              Need to cancel or update your card without signing in?{" "}
              {config?.portalLoginUrl ? <a href={config.portalLoginUrl} className="underline" rel="noopener">Open the Stripe billing portal</a> : "Use the Manage subscription link in any TradeHax receipt email from Stripe"}
              {" "}— it verifies you by email. Or contact <a className="underline" href="mailto:support@tradehaxai.tech">support@tradehaxai.tech</a>.
            </p>
          </section>
        </>
      ) : null}
    </div>
  );
}
