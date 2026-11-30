import type { Metadata } from "next";
import { ModuleFrame } from "@/components/module-frame";
import { TradeJournal } from "@/components/journal/trade-journal";

export const metadata: Metadata = { title: "Trade journal", description: "A free trade journal with P&L review by setup, saved privately in your browser." };

export default function Page() {
  return (
    <ModuleFrame title="Trade journal" lede="Log entries and exits, tag the setup, and review what actually works. Private to this browser, no account needed.">
      <TradeJournal />
    </ModuleFrame>
  );
}
