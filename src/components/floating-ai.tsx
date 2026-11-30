"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";

/** Bottom-right AI button on phones and tablets, above the bottom nav. Hidden on the terminal itself. */
export function FloatingAi() {
  const pathname = usePathname() ?? "/";
  if (pathname.startsWith("/terminal") || pathname.startsWith("/popout")) return null;
  return (
    <Link
      href="/terminal/"
      aria-label="Ask the TradeHax AI Terminal"
      className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex h-12 items-center gap-2 rounded-full bg-gradient-to-b from-[#f5d27a] to-[#d9a43a] px-4 text-sm font-semibold text-[#0b0d12] shadow-[0_10px_30px_-8px_rgba(230,184,74,0.65)] lg:hidden"
    >
      <Sparkles className="size-4" />
      Ask AI
    </Link>
  );
}
