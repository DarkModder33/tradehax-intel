import type { Metadata } from "next";
import { ModuleFrame } from "@/components/module-frame";
import { ScalpSetupsBoard } from "@/components/strategy/scalp-setups";

export const metadata: Metadata = {
  title: "Options scalping setup desk",
  description: "Rule-based options scalping readiness dashboard with gamma, VWAP, flow, volatility, and event gates. No unattended trade execution.",
};

export default function Page() {
  return (
    <ModuleFrame
      title="Options scalping desk"
      lede="Review deterministic SPY, QQQ and SPX setup readiness against available feeds. Missing confirmation data or an unfavorable regime blocks the setup; this page never submits or manages live orders."
    >
      <ScalpSetupsBoard />
    </ModuleFrame>
  );
}
