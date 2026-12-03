import type { MetadataRoute } from "next";
import { NAV_HREFS } from "@/lib/nav/model";
import { loadNews, storyHref } from "@/lib/news/load";
import { TICKER_PAGES } from "@/lib/ticker/profile";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const news = loadNews();
  const pages = [
    ...NAV_HREFS.filter((href) => href !== "/account/"),
    "/legal/terms/",
    "/legal/privacy/",
    "/legal/refunds/",
    "/legal/disclaimer/",
  ].map((href) => ({
    url: `https://tradehaxai.tech${href}`,
    lastModified: new Date("2026-11-16"),
    changeFrequency: (href === "/" || href === "/news/" ? "hourly" : "weekly") as "hourly" | "weekly",
    priority: href === "/" ? 1 : href === "/news/" ? 0.9 : 0.6,
  }));

  const stories = news.stories.map((story) => {
    const ageMs = Date.now() - Date.parse(story.publishedAt);
    const recent = Number.isFinite(ageMs) && ageMs < 7 * 86_400_000;
    return {
      url: `https://tradehaxai.tech${storyHref(story)}`,
      lastModified: new Date(story.publishedAt),
      changeFrequency: (recent ? "daily" : "monthly") as "daily" | "monthly",
      priority: recent ? 0.8 : 0.55,
    };
  });

  const hubs = new Set<string>();
  for (const story of news.stories) {
    hubs.add(`/news/t/${story.ticker}/`);
    hubs.add(`/news/type/${story.type}/`);
    for (const ticker of story.tickers) hubs.add(`/news/t/${ticker}/`);
  }

  const tickers = TICKER_PAGES.map((symbol) => ({
    url: `https://tradehaxai.tech/ticker/${symbol}/`,
    lastModified: new Date(news.generatedAt),
    changeFrequency: "daily" as const,
    priority: 0.7,
  }));

  return [
    ...pages,
    ...tickers,
    ...stories,
    ...[...hubs].map((href) => ({
      url: `https://tradehaxai.tech${href}`,
      lastModified: new Date(news.generatedAt),
      changeFrequency: "daily" as const,
      priority: 0.65,
    })),
  ];
}
