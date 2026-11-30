/** Server-only: reads content/affiliates.json at build time. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { affiliateLinks, type AffiliateLink } from "./slots";

export function loadAffiliates(): AffiliateLink[] {
  try {
    return affiliateLinks(JSON.parse(readFileSync(path.join(process.cwd(), "content", "affiliates.json"), "utf8")));
  } catch {
    return [];
  }
}
