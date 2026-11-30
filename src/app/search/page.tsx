import type { Metadata } from "next";
import { ModuleFrame } from "@/components/module-frame";
import { SearchView, type SearchDoc } from "@/components/search/search-view";
import { snapshot } from "@/lib/intel/snapshot";
import { NAV_GROUPS } from "@/lib/nav/model";
import { loadNews, storyHref } from "@/lib/news/load";
import { TICKER_PAGES } from "@/lib/ticker/profile";

export const metadata: Metadata = { title: "Search tickers, alerts, news and tools", description: "Search TradeHax AI by ticker, topic or plain English, like “best call flow today”." };

export default function Page() {
  const { info, ratings } = snapshot();
  const docs: SearchDoc[] = [
    ...TICKER_PAGES.map((symbol) => ({
      kind: "ticker" as const,
      title: `${symbol} · ${info[symbol]?.name ?? symbol}`,
      href: `/ticker/${symbol}/`,
      text: `${symbol} ${info[symbol]?.name ?? ""} ${info[symbol]?.sector ?? ""} ${info[symbol]?.industry ?? ""}`,
      meta: ratings[symbol]?.rating != null ? `${ratings[symbol].rating!.toFixed(1)}/10` : undefined,
    })),
    ...NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({ kind: "page" as const, title: item.label, href: item.href, text: `${group.label} ${item.label} ${(item as { hint?: string }).hint ?? ""} ${item.keywords ?? ""}`, meta: group.label })),
    ),
    ...loadNews().stories.slice(0, 300).map((story) => ({
      kind: "story" as const,
      title: story.headline,
      href: storyHref(story),
      text: `${story.ticker} ${story.tickers.join(" ")} ${story.type} ${story.dek}`,
      meta: story.day,
    })),
  ];
  const seen = new Set<string>();
  const unique = docs.filter((doc) => (seen.has(doc.href) ? false : (seen.add(doc.href), true)));
  return (
    <ModuleFrame title="Search" lede="Tickers, tools, stories and live alerts. Plain-English questions are turned into filters, so “best call flow today” opens the right alert view.">
      <SearchView docs={unique} known={[...TICKER_PAGES, ...Object.keys(info)]} />
    </ModuleFrame>
  );
}
