import type { Metadata } from "next";
import { ModuleFrame } from "@/components/module-frame";
import { StrategyBuilder } from "@/components/strategy/builder";
import { ScalpSetupsBoard } from "@/components/strategy/scalp-setups";

export const metadata: Metadata = { title: "Strategy Lab" };

export default function Page() {
  return (
    <ModuleFrame title="Options strategy lab" lede="Review deterministic scalp setup rules against available market feeds, then model option structures. Missing or delayed inputs block entries; nothing here submits trades.">
      <ScalpSetupsBoard />
      <details className="surface p-4">
        <summary className="cursor-pointer text-sm font-semibold">Open the option payoff builder</summary>
        <div className="mt-4"><StrategyBuilder /></div>
      </details>
    </ModuleFrame>
  );
}
