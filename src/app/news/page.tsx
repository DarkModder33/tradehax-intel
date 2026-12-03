import type { Metadata } from "next";
import Link from "next/link";
import { ModuleFrame } from "@/components/module-frame";
import { AdSlot, Newsletter } from "@/components/monetization/slots";
import { NewsList } from "@/components/news/list";
import { newsTypeLabel } from "@/lib/news/labels";
import { loadNews, storyHref } from "@/lib/news/load";

export const metadata: Metadata = {
  title: "Market news archive: movers, gamma, flow, insiders",
  description:
    "Searchable market news from TradeHax AI: stock movers, sector rotation, dealer gamma, options flow, short interest, fails-to-deliver, and insider buying. Free archive. Not investment advice.",
  keywords: [
    "stock market news",
    "options flow",
    "gamma flip",
    "sector rotation",
    "insider buying",
    "short interest",
    "TradeHax AI",
  ],
  alternates: { canonical: "https://tradehaxai.tech/news/" },
  openGraph: {
    type: "website",
    title: "Market news archive · TradeHax AI",
    description:
      "Desk notes on movers, gamma, flow, shorts, and insiders — written from public data when a move clears the bar.",
    url: "https://tradehaxai.tech/news/",
    siteName: "TradeHax AI",
  },
  twitter: {
    card: "summary_large_image",
    title: "Market news archive · TradeHax AI",
    description: "Searchable archive of movers, gamma, flow, and insider notes.",
  },
  robots: { index: true, follow: true },
};

export default function Page() {
  const news = loadNews();
  const stories = [...news.stories].sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
  const desk = stories.filter((story) => story.format === "desk");
  const earlier = stories.filter((story) => story.format !== "desk");
  const listed = desk.length ? desk : stories;

  const itemList = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "TradeHax AI market news",
    description: metadata.description,
    url: "https://tradehaxai.tech/news/",
    isPartOf: { "@type": "WebSite", name: "TradeHax AI", url: "https://tradehaxai.tech" },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: listed.length,
      itemListElement: listed.slice(0, 30).map((story, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `https://tradehaxai.tech${storyHref(story)}`,
        name: story.headline,
      })),
    },
  };

  const types = [...new Set(stories.map((s) => s.type))];

  return (
    <ModuleFrame
      title="News"
      lede="Stories written when a move has substance: what happened, why it matters, the levels and what to watch. Quick one-line signals live in Alerts."
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemList) }} />
      <p className="text-xs text-muted-foreground">
        <Link href="/alerts/" className="hover:text-foreground">
          Alerts
        </Link>
        {" · "}
        <a href="/news/feed.xml" className="hover:text-foreground">
          RSS
        </a>
        {" · "}
        <a href="/news/atom.xml" className="hover:text-foreground">
          Atom
        </a>
        {" · "}
        <Link href="/about/methodology/" className="hover:text-foreground">
          Methodology
        </Link>
      </p>
      {types.length ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="text-foreground/70">Browse by type:</span>
          {types.map((type) => (
            <Link key={type} href={`/news/type/${type}/`} className="hover:text-foreground">
              {newsTypeLabel(type)}
            </Link>
          ))}
        </p>
      ) : null}
      <NewsList
        stories={listed}
        empty="No story cleared the bar in the latest run. Alerts carry the smaller moves."
      />
      {desk.length && earlier.length ? (
        <details className="group" open={earlier.length <= 40}>
          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
            Full archive ({earlier.length} earlier notes)
          </summary>
          <div className="mt-3">
            <NewsList stories={earlier} empty="" compact />
          </div>
        </details>
      ) : null}
      <Newsletter />
      <AdSlot />
      <p className="text-xs text-muted-foreground">{news.disclaimer}</p>
    </ModuleFrame>
  );
}
