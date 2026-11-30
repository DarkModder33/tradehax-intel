import type { Metadata } from "next";
import Link from "next/link";
import { ModuleFrame } from "@/components/module-frame";
import { Terminal } from "@/components/terminal/terminal";

export const metadata: Metadata = { title: "AI Analyst terminal", description: "Ask a free AI analyst about any covered ticker, options flow, gamma or the Market Pulse. Answers come only from TradeHax AI's published data." };

export default function Page() {
  return (
    <ModuleFrame title="AI Analyst" lede="Plain-English answers grounded in the same data this site is built from: ratings, flow, gamma, filings, earnings and the desk's stories. It says when it does not know.">
      <Terminal />
      <p className="text-[11px] text-muted-foreground">Runs on Cloudflare Workers AI (free tier) with a per-minute limit and a daily budget; when either is reached you get a rules-based answer instead. AI can be wrong. Not investment advice. <Link className="underline" href="/about/methodology/#ai">How it works</Link></p>
    </ModuleFrame>
  );
}
