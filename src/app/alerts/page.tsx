import type { Metadata } from "next";
import Link from "next/link";
import { AlertsFeed } from "@/components/alerts/feed";
import { ModuleFrame } from "@/components/module-frame";
import { tickerMetaMap } from "@/lib/intel/snapshot";

export const metadata: Metadata = {
  title: "Smart money alerts: scored options sweeps, blocks, dark pool prints and filings",
  description: "Every large options sweep and block scored 0-100 with a visible checklist (ask-side, premium, expiry, size, repeat flow), a one-line summary, and filters by sector, market cap, expiry, premium, side, dark pool and insider.",
};

export default function Page() {
  return (
    <ModuleFrame
      title="Smart money alerts"
      lede="Track where smart money is positioning. Each options print gets a Smart Money Score from a public checklist, plus a one-line read. Filings and dark-pool prints sit in the same feed. For context and analysis, read the news."
    >
      {/* Reserve a screen of height so the footer does not jump when the live feed arrives (CLS). */}
      <div className="min-h-[100svh]">
        <AlertsFeed meta={tickerMetaMap()} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Browser alert rules for your own watchlist are on the <Link href="/alerts/rules/" className="underline hover:text-foreground">rules page</Link>.
      </p>
    </ModuleFrame>
  );
}
