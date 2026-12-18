import type { Metadata } from "next";
import { CommandDesk } from "@/components/command/command-desk";
import { ModuleFrame } from "@/components/module-frame";

export const metadata: Metadata = {
  title: "Command — levels, net premium, flow",
  description:
    "One screen: dealer key levels (call wall, put wall, gamma flip), net call vs put premium for the ticker, and scored flow plus dark-pool context.",
};

export default function Page() {
  return (
    <ModuleFrame
      title="Command"
      lede="Three competitor jobs on one screen: SpotGamma-style key levels, Unusual Whales-style net premium lean, and a Cheddar/FlowAlgo-style flow read. Pop it out and keep it beside the desk."
    >
      <CommandDesk />
    </ModuleFrame>
  );
}
