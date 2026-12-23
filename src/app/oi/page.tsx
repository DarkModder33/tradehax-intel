import type { Metadata } from "next";
import { DatasetView } from "@/components/datasets/dataset-view";
import { ModuleFrame } from "@/components/module-frame";

export const metadata: Metadata = { title: "OI change" };

export default function Page() {
  return (
    <ModuleFrame title="OI change" lede="Compare open interest with an earlier session from the same data source. Intraday refreshes retain the prior-session baseline. Missing observations are not treated as zero.">
      <DatasetView file="oi-change" title="OI change" />
    </ModuleFrame>
  );
}
