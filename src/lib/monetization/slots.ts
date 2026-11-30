
export interface AffiliateLink {
  href: string;
  label: string;
}

type Env = Record<string, string | undefined>;

export type AdPlacement = "default" | "in-article" | "mid-article" | "end-article";

const PLACEMENT_VARS: Record<AdPlacement, string> = {
  default: "NEXT_PUBLIC_ADSENSE_SLOT",
  "in-article": "NEXT_PUBLIC_ADSENSE_SLOT_INARTICLE",
  "mid-article": "NEXT_PUBLIC_ADSENSE_SLOT_MID",
  "end-article": "NEXT_PUBLIC_ADSENSE_SLOT_END",
};

/** A valid ca-pub client id, or null. Anything else (unset, typo) renders no ads at all. */
export function adsenseClient(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const id = value.startsWith("ca-") ? value : `ca-${value}`;
  return /^ca-pub-[0-9]{10,20}$/.test(id) ? id : null;
}

/** Client and slot for one placement. Placement slots fall back to NEXT_PUBLIC_ADSENSE_SLOT. */
export function adsenseConfig(env: Env = process.env, placement: AdPlacement = "default"): { client: string; slot: string } | null {
  const client = adsenseClient(env.NEXT_PUBLIC_ADSENSE_CLIENT);
  const slot = (env[PLACEMENT_VARS[placement]]?.trim() || env.NEXT_PUBLIC_ADSENSE_SLOT?.trim() || "").replace(/\D/g, "");
  if (!client || !slot) return null;
  return { client, slot };
}

export function adsTxtLine(client: string | undefined): string | null {
  const id = (client ?? "").trim().replace(/^ca-/, "");
  if (!/^pub-[0-9]+$/.test(id)) return null;
  return `google.com, ${id}, DIRECT, f08c47fec0942fa0\n`;
}

export function newsletterUrl(env: Env = process.env): string | null {
  const url = env.NEXT_PUBLIC_NEWSLETTER_URL?.trim() ?? "";
  return url || null;
}

export function gscToken(env: Env = process.env): string | null {
  const token = env.NEXT_PUBLIC_GSC_VERIFICATION?.trim() ?? "";
  return token || null;
}

export function affiliateLinks(rows: unknown): AffiliateLink[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is AffiliateLink => {
    if (!row || typeof row !== "object") return false;
    const candidate = row as AffiliateLink;
    return typeof candidate.href === "string" && candidate.href.startsWith("https://") && typeof candidate.label === "string" && candidate.label.trim().length > 0;
  });
}

