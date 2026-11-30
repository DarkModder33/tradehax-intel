import type { Metadata } from "next";
import { ModuleFrame } from "@/components/module-frame";
import { WatchlistView } from "@/components/watchlist/watchlist-view";
import { boardRows } from "@/lib/intel/snapshot";

export const metadata: Metadata = { title: "Watchlist", description: "A free watchlist with ratings, day moves and smart money alerts on your names. No account needed." };

export default function Page() {
  return (
    <ModuleFrame title="Your watchlist" lede="Ratings, last-session moves and the highest-scoring alerts for the names you follow. Your home page opens on these too.">
      <WatchlistView board={boardRows()} />
    </ModuleFrame>
  );
}
