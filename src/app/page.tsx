import { HomeHero } from "@/components/home/hero";
import { SiteFooter } from "@/components/module-frame";
import { SiteNav } from "@/components/site-nav";
import { readData } from "@/lib/intel/build-data";
import { boardRows, snapshot } from "@/lib/intel/snapshot";
import { trackRecord, type IntelHistory } from "@/lib/intel/track";
import { loadNews } from "@/lib/news/load";

export default function Page() {
  const all = [...loadNews().stories]
    .filter((story) => story.passedMateriality !== false)
    .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
  // Desk-format stories first; older templated notes only fill empty slots.
  const stories = [...all.filter((story) => story.format === "desk"), ...all.filter((story) => story.format !== "desk")];
  // One story per type first so the list is not four rows of the same file.
  const seen = new Set<string>();
  const varied = stories.filter((story) => (seen.has(story.type) ? false : (seen.add(story.type), true)));
  const top = [...varied, ...stories.filter((story) => !varied.includes(story))].slice(0, 4);
  const snap = snapshot();
  const board = boardRows();
  const rated = Object.values(board).filter((row) => row.rating != null).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const track = trackRecord(readData<IntelHistory>("intel-history.json"));
  return (
    <div className="min-h-dvh">
      <SiteNav />
      <HomeHero
        stories={top}
        pulse={snap.pulse}
        board={board}
        track={track}
        generatedAt={snap.generatedAt}
        datasets={Object.keys(snap.bundle.manifest?.datasets ?? {}).length}
        leaders={{ bullish: rated.slice(0, 3), bearish: rated.slice(-3).reverse() }}
      />
      <div className="mx-auto max-w-[1440px] px-4 pb-20 md:px-6 md:pb-8">
        <SiteFooter />
      </div>
    </div>
  );
}
