"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { SYMBOL_EVENT } from "@/lib/options/symbol-selection";

/** Next Link navigation can update search params without firing native popstate.
 * This isolated, nonvisual Suspense boundary keeps the surrounding static export intact. */
export function SymbolNavigationObserver() {
  const query = useSearchParams().toString();
  useEffect(() => {
    window.dispatchEvent(new Event(SYMBOL_EVENT));
  }, [query]);
  return null;
}
