# TradeHax AI brand mini-guide

## The marks

| Asset | File | Use |
|---|---|---|
| Icon mark | `public/brand/mark.svg` (also `src/app/icon.svg`) | Favicon, app icons, avatars, bylines, anywhere square |
| Logo, dark grounds | `public/brand/logo-dark.svg` | Site header and footer, dark slides, OG images |
| Logo, light grounds | `public/brand/logo-light.svg` | Print, light docs, partner pages |
| App icons | `src/app/apple-icon.png` (180), `public/icon-192.png`, `public/icon-512.png` | PWA and iOS home screen (rendered from the mark with resvg) |
| React | `BrandMark`, `Wordmark`, `BrandLink`, `DeskByline` in `src/components/brand.tsx` | In-app use; never re-draw the mark by hand |

**The mark** is a rounded gold tile (64×64, corner radius 15) holding a dark "H" whose crossbar is a rising arrow: trading plus the TradeHax initial. It must read at 16 px, so do not add detail.

**The wordmark** is "TradeHax" in a heavy sans, followed by "AI" in gold. Always one word, capital T and H, no space: TradeHax AI.

## Color

| Token | Hex | Role |
|---|---|---|
| Gold light | `#F5D27A` | Gradient start, highlights |
| Gold | `#E6B84A` | "AI" on dark, accents, primary buttons |
| Gold deep | `#D19A2E` | Gradient end |
| Gold on light | `#B07A12` | "AI" on light grounds (contrast) |
| Ink | `#0B0D12` | The H, the site background, manifest theme |
| Bull | `#3DDC97` | Up, bullish, long gamma |
| Bear | `#FF6B5A` | Down, bearish, short gamma |

Gold is the brand color; green and red only ever mean direction.

## Rules

- Clear space around the logo: at least the height of the "H" bar on every side.
- Minimum sizes: mark 16 px, full logo 96 px wide.
- Do not recolor the tile, stretch it, add shadows to the wordmark, or set "AI" in any color but gold.
- On photos or busy grounds, use the mark alone on its own tile.
- Every news article shows the `DeskByline` (mark + "TradeHax AI Desk"), and every share image (`/news/og/<slug>.png`, 1200×630, `scripts/news/og.mjs`) carries the mark and wordmark top-left and `tradehaxai.tech` in the footer. Discord embeds use these images, so social posts carry the logo too. Telegram posts are text only.

## Voice

Trader-speak, plain and specific: "Where market makers may be forced to hedge", not "Gamma exposure analytics". Every number names its source and time. No hype words, no predictions, no invented track records.
