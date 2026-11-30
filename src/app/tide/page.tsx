import type { Metadata } from "next";
import { PulseBreakdown, PulseCard } from "@/components/intel/pulse-card";
import { TideBoard } from "@/components/live/tide-board";
import { ModuleFrame } from "@/components/module-frame";
import { snapshot } from "@/lib/intel/snapshot";

export const metadata: Metadata = {
  title: "Market Pulse score and options tide",
  description: "A 0-100 Market Pulse from options flow, breadth, dealer gamma and volatility, plus cumulative call and put premium through the session.",
};

export default function Page() {
  const { pulse } = snapshot();
  return (
    <ModuleFrame title="Market Pulse & options tide" lede="One 0-100 read of the tape from four measured components, then the live tide of call versus put premium. Every component shows its input.">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <PulseCard pulse={pulse} href="/about/methodology/#pulse" />
        <PulseBreakdown pulse={pulse} />
      </div>
      <h2 className="section-title mt-2">Options tide (live, delayed)</h2>
      <p className="-mt-2 text-[12px] text-muted-foreground">Cumulative call and put premium for the polled names, plus a sector split and an ETF-only line. This is not the whole options market.</p>
      <TideBoard />
    </ModuleFrame>
  );
}
