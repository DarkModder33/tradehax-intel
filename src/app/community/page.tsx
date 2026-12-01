import type { Metadata } from "next";
import Link from "next/link";
import { ModuleFrame } from "@/components/module-frame";

export const metadata: Metadata = { title: "Community and alert channels", description: "Get TradeHax AI alerts and desk stories in the free Telegram channel and Discord server." };

export default function Page() {
  return (
    <ModuleFrame title="Community" lede="Follow the desk where you already are. Channels post automatically when a story or a large alert clears the bar.">
      <div className="grid gap-4 md:grid-cols-2">
        <a href="https://t.me/tradehsxintel" target="_blank" rel="noopener noreferrer" className="surface accent-top block p-5 hover:-translate-y-0.5">
          <p className="pill pill-gold">Live</p>
          <h2 className="mt-3 text-[20px] font-bold">Telegram: TradeHax Intel</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">Desk stories and the largest sweeps and blocks, as they post. Free, read-only channel.</p>
          <p className="mt-4 text-[14px] font-semibold text-gold">Join on Telegram →</p>
        </a>
        <a href="https://discord.gg/YUyvH23Jc" target="_blank" rel="noopener noreferrer" className="surface accent-top block p-5 hover:-translate-y-0.5">
          <p className="pill pill-gold">Live</p>
          <h2 className="mt-3 text-[20px] font-bold">Discord: TradeHax Intel</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">The same desk stories and big-flow alerts, plus a place to talk setups with other traders. Free.</p>
          <p className="mt-4 text-[14px] font-semibold text-gold">Join on Discord →</p>
        </a>
        <div className="surface p-5">
          <h2 className="text-[20px] font-bold">Prefer the site?</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">Build a watchlist and the home page opens on your names and their alerts. No account.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/watchlist/" className="btn-ghost h-10 px-4">Watchlist</Link>
            <a href="/news/feed.xml" className="btn-ghost h-10 px-4">RSS feed</a>
          </div>
        </div>
      </div>
      <p className="text-[12px] text-muted-foreground">Posts are generated from data; they are not trade recommendations. Never send anyone money or keys because of a message claiming to be TradeHax.</p>
    </ModuleFrame>
  );
}
