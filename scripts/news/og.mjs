// Per-article share cards (1200x630) with the TradeHax AI logo, headline, key numbers and a spark chart.
// Discord embeds use these images, so the logo also rides along on every social post that links a story.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import React from "react";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const root = process.cwd();
const fontDir = path.join(root, "scripts", "news", "fonts");
const source = path.resolve(process.env.NEWS_FILE ?? path.join(root, "content", "news", "stories.json"));
const outDir = path.join(root, "public", "news", "og");
const h = React.createElement;

const TYPE_LABEL = { mover: "Top movers", flow: "Options flow", rotation: "Sector rotation", earnings: "Earnings moves", short: "Short interest", ftd: "Fails to deliver", insider: "Insider filings", macro: "Macro", congress: "Congress trades" };

function stamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" }).format(date);
}

function sparkPath(values, width, height) {
  const clean = values.filter((value) => Number.isFinite(value));
  if (clean.length < 2) return null;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  if (max === min) return null;
  const step = width / (clean.length - 1);
  return clean.map((value, index) => `${index ? "L" : "M"}${(index * step).toFixed(1)} ${(height - ((value - min) / (max - min)) * height).toFixed(1)}`).join(" ");
}

export function card(story, markUri) {
  const spark = Array.isArray(story.spark) ? story.spark.map(Number) : [];
  const line = spark.length >= 4 ? sparkPath(spark, 400, 110) : null;
  const up = spark.length >= 2 ? spark.at(-1) >= spark[0] : true;
  const color = up ? "#3DDC97" : "#FF6B5A";
  const chart = line
    ? h("img", { width: 400, height: 120, src: `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -6 408 122" width="400" height="120"><path d="${line} L400 110 L0 110 Z" fill="${color}" fill-opacity="0.12"/><path d="${line}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>`).toString("base64")}` })
    : null;
  const numbers = (story.keyNumbers ?? []).slice(0, 3);
  const headline = String(story.headline ?? "").length > 110 ? `${String(story.headline).slice(0, 107)}…` : story.headline;
  return h(
    "div",
    { style: { width: "1200px", height: "630px", display: "flex", flexDirection: "column", padding: "44px 60px", fontFamily: "Liberation Sans", color: "#F3F4F6", background: "linear-gradient(135deg, #0B0D12 0%, #141824 60%, #1C1A12 100%)" } },
    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "1080px" } },
      h("div", { style: { display: "flex", alignItems: "center", gap: "16px" } },
        h("img", { width: 56, height: 56, src: markUri }),
        h("div", { style: { display: "flex", fontSize: "34px", fontWeight: 700, letterSpacing: "-1px" } }, "TradeHax", h("span", { style: { color: "#E6B84A", marginLeft: "10px" } }, "AI")),
      ),
      h("div", { style: { display: "flex", fontSize: "22px", color: "#9CA3AF" } }, `${TYPE_LABEL[story.type] ?? "Market desk"} · ${stamp(story.publishedAt)}`),
    ),
    h("div", { style: { display: "flex", flexDirection: "column", justifyContent: "center", gap: "18px", width: "1080px", height: "300px" } },
      story.ticker ? h("div", { style: { display: "flex" } }, h("div", { style: { display: "flex", fontSize: "24px", fontWeight: 700, color: "#0B0D12", background: "#E6B84A", padding: "4px 14px", borderRadius: "8px" } }, `$${story.ticker}`)) : null,
      h("div", { style: { display: "flex", fontSize: "52px", fontWeight: 700, lineHeight: 1.12, letterSpacing: "-1px" } }, headline),
    ),
    h("div", { style: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", width: "1080px", height: "120px" } },
      h("div", { style: { display: "flex", gap: "14px", width: "640px" } },
        ...numbers.map((item, index) => h("div", { key: String(index), style: { display: "flex", flexDirection: "column", width: "200px", padding: "12px 16px", borderRadius: "14px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.10)" } },
          h("div", { style: { display: "flex", fontSize: "16px", color: "#9CA3AF", lineHeight: 1.2 } }, String(item.label).slice(0, 34)),
          h("div", { style: { display: "flex", fontSize: "30px", fontWeight: 700 } }, String(item.value).slice(0, 12)),
        )),
      ),
      chart,
    ),
    h("div", { style: { display: "flex", justifyContent: "space-between", width: "1080px", marginTop: "28px", fontSize: "19px", color: "#9CA3AF" } },
      h("div", { style: { display: "flex" } }, "tradehaxai.tech"),
      h("div", { style: { display: "flex" } }, "Auto-generated from market data. Not investment advice."),
    ),
  );
}

export async function renderCard(story, fonts, markUri) {
  const svg = await satori(card(story, markUri), { width: 1200, height: 630, fonts });
  return new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
}

export async function loadAssets() {
  const [regular, bold, mark] = await Promise.all([
    readFile(path.join(fontDir, "LiberationSans-Regular.ttf")),
    readFile(path.join(fontDir, "LiberationSans-Bold.ttf")),
    readFile(path.join(root, "public", "brand", "mark.svg")),
  ]);
  return {
    fonts: [
      { name: "Liberation Sans", data: regular, weight: 400, style: "normal" },
      { name: "Liberation Sans", data: bold, weight: 700, style: "normal" },
    ],
    markUri: `data:image/svg+xml;base64,${mark.toString("base64")}`,
  };
}

if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  try {
    const { fonts, markUri } = await loadAssets();
    const payload = JSON.parse(await readFile(source, "utf8"));
    await mkdir(outDir, { recursive: true });
    let written = 0;
    for (const story of payload.stories ?? []) {
      try {
        await writeFile(path.join(outDir, `${story.slug}.png`), await renderCard(story, fonts, markUri));
        written += 1;
      } catch (error) {
        console.error(`og: ${story.slug} skipped: ${error instanceof Error ? error.message : error}`);
      }
    }
    // Site-wide default share card.
    const site = { type: "", publishedAt: new Date().toISOString(), headline: "Institutional market intelligence for retail traders", ticker: "", keyNumbers: [{ label: "Tickers tracked", value: "51" }, { label: "Data refresh", value: "~30 min" }, { label: "Price", value: "Free" }], spark: [] };
    await writeFile(path.join(root, "src", "app", "opengraph-image.png"), await renderCard(site, fonts, markUri));
    console.log(`og: ${written} images`);
  } catch (error) {
    console.error(`og: ${error instanceof Error ? error.message : error}`);
  }
}
