import type { Metadata } from "next";
import { ModuleFrame } from "@/components/module-frame";
import { GexBoard } from "@/components/options/gex-board";

export const metadata: Metadata = {
  title: "Gamma exposure (GEX) by strike, gamma flip and dealer hedging simulator",
  description: "Where market makers may be forced to hedge: free GEX by strike, call and put walls, the gamma flip and a price simulation from the delayed options chain.",
};

export default function Page() {
  return (
    <ModuleFrame title="Gamma: where market makers may be forced to hedge" lede="Dealer gamma by strike from the delayed options chain. Above the flip, dealer hedging tends to absorb moves. Below it, hedging can push price further in the same direction.">
      <GexBoard />
    </ModuleFrame>
  );
}
