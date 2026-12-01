"use client";

import { useEffect, useMemo, useRef } from "react";
import { adsenseConfig, type AdPlacement } from "@/lib/monetization/slots";
import { usePlan } from "@/components/account/use-plan";

// NEXT_PUBLIC_ values are inlined at build time, so an unset client means this whole component is inert.
const ENV = {
  NEXT_PUBLIC_ADSENSE_CLIENT: process.env.NEXT_PUBLIC_ADSENSE_CLIENT,
  NEXT_PUBLIC_ADSENSE_SLOT: process.env.NEXT_PUBLIC_ADSENSE_SLOT,
  NEXT_PUBLIC_ADSENSE_SLOT_INARTICLE: process.env.NEXT_PUBLIC_ADSENSE_SLOT_INARTICLE,
  NEXT_PUBLIC_ADSENSE_SLOT_MID: process.env.NEXT_PUBLIC_ADSENSE_SLOT_MID,
  NEXT_PUBLIC_ADSENSE_SLOT_END: process.env.NEXT_PUBLIC_ADSENSE_SLOT_END,
};

let scriptRequested = false;

function loadScript(client: string) {
  if (scriptRequested) return;
  scriptRequested = true;
  if (document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(script);
}

/**
 * The AdSense script loads only when a slot comes within 600px of the viewport, so readers who
 * never scroll to an ad never load Google's script. Consent messaging (EEA/UK) is configured in
 * AdSense under Privacy & messaging and rides on the same script.
 */
export function LazyAd({ placement }: { placement: AdPlacement }) {
  const plan = usePlan();
  // Pro members are ad-free: no slot, no script.
  const config = useMemo(() => (plan === "pro" ? null : adsenseConfig(ENV, placement)), [placement, plan]);
  const ref = useRef<HTMLModElement>(null);
  useEffect(() => {
    if (!config || !ref.current) return;
    const node = ref.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadScript(config.client);
        try {
          ((window as unknown as { adsbygoogle?: unknown[] }).adsbygoogle ||= []).push({});
        } catch {
          // An ad blocker or a slot error leaves the reserved space empty; the page still works.
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [config]);
  if (!config) return null;
  return (
    <aside aria-label="Advertisement" className="my-2 max-w-3xl">
      <p className="mb-1 text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Advertisement</p>
      <ins
        ref={ref}
        className="adsbygoogle ad-slot block overflow-hidden rounded-lg bg-white/[0.02]"
        style={{ display: "block" }}
        data-ad-client={config.client}
        data-ad-slot={config.slot}
        data-ad-format={placement === "in-article" || placement === "mid-article" ? "fluid" : "auto"}
        {...(placement === "in-article" || placement === "mid-article" ? { "data-ad-layout": "in-article" } : {})}
        data-full-width-responsive="true"
      />
    </aside>
  );
}
