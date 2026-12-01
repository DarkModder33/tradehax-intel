"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Lock, Sparkles } from "lucide-react";
import { PRO_FEATURES, TRIAL_DAYS, can, type Feature } from "@/lib/account/plans";
import { cn } from "@/lib/utils";
import { useAccount } from "./use-plan";

export function upgradeHref(feature?: Feature) {
  return feature ? `/plans/?f=${feature}` : "/plans/";
}

/**
 * Wraps a Pro feature. Free visitors see a blurred, non-interactive preview with an honest pitch
 * and a trial button. The preview is inert and hidden from assistive tech; the pitch is not.
 */
export function ProGate({ feature, children, preview, className }: { feature: Feature; children: ReactNode; preview?: ReactNode; className?: string }) {
  const { plan } = useAccount();
  if (can(plan, feature)) return <>{children}</>;
  const info = PRO_FEATURES[feature];
  return (
    <div className={cn("relative min-h-[16rem] overflow-hidden rounded-2xl", className)} data-gate={feature}>
      <div aria-hidden="true" inert className="pointer-events-none select-none opacity-60 blur-[5px] saturate-50">
        {preview ?? children}
      </div>
      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[#08090b]/30 via-[#08090b]/70 to-[#08090b]/90 p-4">
        <div className="surface-glass max-w-md rounded-2xl p-5 text-center shadow-2xl shadow-black/50">
          <p className="pill pill-gold mx-auto inline-flex items-center gap-1.5"><Lock className="size-3" />Pro</p>
          <h3 className="mt-2 text-[17px] font-semibold">{info.title}</h3>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{info.pitch}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href={upgradeHref(feature)} className="btn-primary h-10 px-4 text-[13.5px]">Try Pro free for {TRIAL_DAYS} days</Link>
            <Link href="/account/" className="btn-ghost h-10 px-4 text-[13.5px]">I have Pro</Link>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">$29/mo after the trial. Cancel online anytime.</p>
        </div>
      </div>
    </div>
  );
}

/** Small inline lock for a single control (a filter, a toggle). */
export function ProLock({ feature, label }: { feature: Feature; label?: string }) {
  return (
    <Link href={upgradeHref(feature)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[oklch(0.84_0.12_88/0.35)] bg-[oklch(0.84_0.12_88/0.08)] px-2.5 text-[12px] font-medium text-gold hover:bg-[oklch(0.84_0.12_88/0.16)]" title={PRO_FEATURES[feature].pitch}>
      <Lock className="size-3" />
      {label ?? PRO_FEATURES[feature].title}
      <span className="rounded bg-gold/20 px-1 text-[10px] tracking-wide uppercase">Pro</span>
    </Link>
  );
}

/** Nav button: "Go Pro" for free visitors, "Pro" badge linking to the account for members. */
export function PlanButton({ onNavigate }: { onNavigate?: () => void }) {
  const { plan, account } = useAccount();
  if (plan === "pro") {
    return (
      <Link href="/account/" onClick={onNavigate} className="flex h-8 items-center gap-1.5 rounded-md border border-white/[0.08] px-2.5 text-xs font-medium text-gold hover:border-white/20" aria-label="Your Pro account">
        <Sparkles className="size-3.5" />Pro
      </Link>
    );
  }
  return (
    <Link href={account?.signedIn ? "/account/" : "/plans/"} onClick={onNavigate} className="flex h-8 items-center rounded-md bg-gold px-2.5 text-xs font-semibold text-[#111] transition-opacity hover:opacity-90" data-cta="go-pro">
      {account?.signedIn ? "Account" : "Go Pro"}
    </Link>
  );
}
