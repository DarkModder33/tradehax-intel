import type { Metadata } from "next";
import { ModuleFrame } from "@/components/module-frame";
import { ForecastBoard } from "@/components/forecast/board";

export const metadata: Metadata = {
  title: "Next session",
  description: "A walk-forward lean for the next session. Delayed bars, a measured hit rate, not a promise.",
};

export default function Page() {
  return (
    <ModuleFrame
      title="Next session"
      lede="Four small models replay the last six months of delayed daily bars, keep the ones that missed less, and print a lean for the next session. The hit rate is that replay. It is not a forecast you should trade on."
    >
      <ForecastBoard />
    </ModuleFrame>
  );
}
