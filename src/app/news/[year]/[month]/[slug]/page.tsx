import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeskByline } from "@/components/brand";
import { Takeaways } from "@/components/intel/rating";
import { etStamp } from "@/components/intel/trust-strip";
import { ModuleFrame } from "@/components/module-frame";
import { AdSlot, AffiliateBlock } from "@/components/monetization/slots";
import { StoryGraphic } from "@/components/news/story-graphic";
import { pulseAsRating } from "@/lib/intel/rating";
import { snapshot } from "@/lib/intel/snapshot";
import { newsTypeLabel } from "@/lib/news/labels";
import { findStory, loadNews, storyHref, type Story } from "@/lib/news/load";
import { bestTickerPath } from "@/lib/ticker/route";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadNews().stories.map((story) => {
    const [year, month] = story.day.split("-");
    return { year, month, slug: story.slug };
  });
}

function storyKeywords(story: Story): string[] {
  const words = new Set<string>([
    story.ticker,
    ...story.tickers,
    newsTypeLabel(story.type),
    story.type,
    "stock market",
    "market news",
    "TradeHax AI",
  ].filter((w) => w && w !== "SECTORS"));
  return [...words];
}

export async function generateMetadata({ params }: { params: Promise<{ year: string; month: string; slug: string }> }): Promise<Metadata> {
  const { year, month, slug } = await params;
  const story = findStory(year, month, slug);
  if (!story) return { title: "Missing story", robots: { index: false, follow: false } };
  const url = `https://tradehaxai.tech${storyHref(story)}`;
  const image = `https://tradehaxai.tech/news/og/${story.slug}.png`;
  const typeLabel = newsTypeLabel(story.type);
  const title =
    story.ticker && story.ticker !== "SECTORS"
      ? `${story.headline} | ${story.ticker} ${typeLabel}`
      : `${story.headline} | ${typeLabel}`;
  const description =
    story.dek.length > 155 ? `${story.dek.slice(0, 152).trim()}…` : story.dek;
  return {
    title,
    description,
    keywords: storyKeywords(story),
    authors: [{ name: "TradeHax AI Desk", url: "https://tradehaxai.tech/about/" }],
    creator: "TradeHax AI",
    publisher: "TradeHax AI",
    category: typeLabel,
    alternates: { canonical: url },
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    openGraph: {
      type: "article",
      title: story.headline,
      description,
      url,
      siteName: "TradeHax AI",
      locale: "en_US",
      publishedTime: story.publishedAt,
      modifiedTime: story.publishedAt,
      section: typeLabel,
      tags: storyKeywords(story),
      images: [{ url: image, width: 1200, height: 630, alt: story.headline }],
    },
    twitter: {
      card: "summary_large_image",
      title: story.headline,
      description,
      images: [image],
    },
  };
}

function jsonLd(story: Story) {
  const url = `https://tradehaxai.tech${storyHref(story)}`;
  const image = `https://tradehaxai.tech/news/og/${story.slug}.png`;
  const typeLabel = newsTypeLabel(story.type);
  const wordCount = (story.body ?? []).join(" ").trim().split(/\s+/).filter(Boolean).length;
  return [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: story.headline,
      description: story.dek,
      datePublished: story.publishedAt,
      dateModified: story.publishedAt,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      url,
      image: [image],
      articleSection: typeLabel,
      keywords: storyKeywords(story).join(", "),
      wordCount: wordCount || undefined,
      inLanguage: "en-US",
      isAccessibleForFree: true,
      author: {
        "@type": "Organization",
        name: "TradeHax AI Desk",
        url: "https://tradehaxai.tech/about/",
      },
      publisher: {
        "@type": "Organization",
        name: "TradeHax AI",
        url: "https://tradehaxai.tech",
        logo: {
          "@type": "ImageObject",
          url: "https://tradehaxai.tech/icon-512.png",
          width: 512,
          height: 512,
        },
      },
      about:
        story.ticker && story.ticker !== "SECTORS"
          ? { "@type": "Corporation", name: story.ticker, tickerSymbol: story.ticker }
          : undefined,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://tradehaxai.tech/" },
        { "@type": "ListItem", position: 2, name: "News", item: "https://tradehaxai.tech/news/" },
        {
          "@type": "ListItem",
          position: 3,
          name: typeLabel,
          item: `https://tradehaxai.tech/news/type/${story.type}/`,
        },
        ...(story.ticker && story.ticker !== "SECTORS"
          ? [
              {
                "@type": "ListItem",
                position: 4,
                name: story.ticker,
                item: `https://tradehaxai.tech/news/t/${story.ticker}/`,
              },
              { "@type": "ListItem", position: 5, name: story.headline, item: url },
            ]
          : [{ "@type": "ListItem", position: 4, name: story.headline, item: url }]),
      ],
    },
  ];
}

function byline(story: Story) {
  const date = new Date(story.publishedAt);
  return Number.isNaN(date.getTime())
    ? story.day
    : new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date) + " ET";
}

function DeskArticle({ story }: { story: Story }) {
  return (
    <article className="grid max-w-3xl gap-5" itemScope itemType="https://schema.org/NewsArticle">
      <meta itemProp="headline" content={story.headline} />
      <meta itemProp="datePublished" content={story.publishedAt} />
      <p className="text-[16px] leading-relaxed text-foreground/95" itemProp="description">
        {story.lede}
      </p>
      {(story.sections ?? []).map((section, index) => (
        <div key={section.heading} className="grid gap-5">
          <section>
            <h2 className="mb-1.5 text-[15px] font-semibold">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 48)} className="text-[15px] leading-relaxed text-foreground/85" itemProp="articleBody">
                {paragraph}
              </p>
            ))}
          </section>
          {index === 0 ? <AdSlot placement="mid-article" /> : null}
        </div>
      ))}
      {story.table ? (
        <section className="surface overflow-x-auto">
          <table className="w-full text-[13px]">
            <caption className="px-4 pt-3 text-left text-[12px] font-medium text-muted-foreground">{story.table.caption}</caption>
            <thead>
              <tr>
                {story.table.columns.map((column, index) => (
                  <th key={column} className={index === 0 ? "px-4 py-2 text-left" : "px-4 py-2 text-right"}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {story.table.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, index) => (
                    <td key={`${index}-${cell}`} className={index === 0 ? "px-4 py-1.5" : "px-4 py-1.5 text-right font-mono"}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
      {story.watch?.length ? (
        <section>
          <h2 className="mb-1.5 text-[15px] font-semibold">What to watch</h2>
          <ul className="grid gap-1.5 pl-4 text-[15px] leading-relaxed text-foreground/85 [list-style:disc]">
            {story.watch.map((item) => (
              <li key={item.slice(0, 48)}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="text-[11px] text-muted-foreground">
        Sources: {story.sources.map((source) => source.name).join("; ")}. {story.disclaimer}{" "}
        <Link href={story.methodology} className="hover:text-foreground">
          Methodology
        </Link>
      </p>
    </article>
  );
}

function takeawaysFor(story: Story) {
  const snap = snapshot();
  const asOf = etStamp(snap.generatedAt);
  if (story.ticker === "SECTORS" || !snap.ratings[story.ticker]) {
    return {
      rating: pulseAsRating(snap.pulse),
      title: "AI Takeaways: the market right now",
      context: `Market Pulse ${snap.pulse.score ?? "n/a"}/100, generated by fixed rules from the latest data run, not from this story alone.`,
      asOf,
    };
  }
  return {
    rating: snap.ratings[story.ticker],
    title: `AI Takeaways: ${story.ticker}`,
    context: `Generated by fixed rules from the latest data run (${asOf}), which may be newer than this story.`,
    asOf,
  };
}

export default async function Page({ params }: { params: Promise<{ year: string; month: string; slug: string }> }) {
  const { year, month, slug } = await params;
  const story = findStory(year, month, slug);
  if (!story) notFound();
  const takeaways = takeawaysFor(story);
  return (
    <ModuleFrame title={story.headline} lede={story.dek}>
      {jsonLd(story).map((block) => (
        <script key={block["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }} />
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/[0.06] py-3">
        <DeskByline published={byline(story)} />
        <p className="text-xs text-muted-foreground">
          <Link href="/news/" className="hover:text-foreground">
            News
          </Link>
          {" · "}
          <Link href={`/news/type/${story.type}/`} className="hover:text-foreground">
            {newsTypeLabel(story.type)}
          </Link>
          {story.ticker !== "SECTORS" ? (
            <>
              {" · "}
              <Link href={bestTickerPath(story.ticker)} className="hover:text-foreground">
                {story.ticker} page
              </Link>
              {" · "}
              <Link href={`/alerts/?t=${story.ticker}`} className="hover:text-foreground">
                {story.ticker} alerts
              </Link>
            </>
          ) : null}
        </p>
      </div>
      <div className="grid max-w-3xl gap-5">
        <Takeaways rating={takeaways.rating} title={takeaways.title} context={takeaways.context} />
        <AdSlot placement="in-article" />
        <StoryGraphic story={story} />
      </div>
      {story.format === "desk" ? (
        <DeskArticle story={story} />
      ) : (
        <>
          <article className="max-w-3xl space-y-3 text-[15px] leading-relaxed" itemScope itemType="https://schema.org/NewsArticle">
            <meta itemProp="headline" content={story.headline} />
            <meta itemProp="datePublished" content={story.publishedAt} />
            {story.body.slice(0, 1).map((paragraph) => (
              <p key={paragraph.slice(0, 48)} itemProp="articleBody">
                {paragraph}
              </p>
            ))}
          </article>
          <AdSlot placement="mid-article" />
          <div className="max-w-3xl space-y-3 text-[15px] leading-relaxed">
            {story.body.slice(1).map((paragraph) => (
              <p key={paragraph.slice(0, 48)}>{paragraph}</p>
            ))}
          </div>
          <div className="max-w-3xl overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Key numbers</caption>
              <thead>
                <tr>
                  <th className="py-1 pr-3 text-left">Figure</th>
                  <th className="py-1 pr-3 text-left">Value</th>
                  <th className="py-1 pr-3 text-left">Source</th>
                  <th className="py-1 text-left">As of</th>
                </tr>
              </thead>
              <tbody>
                {story.keyNumbers.map((item) => (
                  <tr key={item.label}>
                    <td className="py-1 pr-3">{item.label}</td>
                    <td className="py-1 pr-3 font-mono">{item.value}</td>
                    <td className="py-1 pr-3">{item.source}</td>
                    <td className="whitespace-nowrap py-1">{asOfLabel(item.asOf)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            {story.disclaimer}{" "}
            <Link href={story.methodology} className="hover:text-foreground">
              Methodology
            </Link>
          </p>
        </>
      )}
      <AdSlot placement="end-article" />
      <AffiliateBlock />
    </ModuleFrame>
  );
}

/** ISO timestamps read as a New York date; anything else is shown as stored. */
function asOfLabel(value: string): string {
  const ms = Date.parse(value);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || Number.isNaN(ms)) return value;
  return new Date(ms).toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
