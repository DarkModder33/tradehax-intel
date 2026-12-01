/** Browser client for the tradehax-ai Worker, with a rules-based fallback from the published digest. */
import { datasetUrl } from "@/lib/sources/manifest";
import { authHeaders } from "@/lib/account/store";

export const AI_URL = (process.env.NEXT_PUBLIC_AI_URL ?? "https://tradehax-ai.mike-flaherty.workers.dev").replace(/\/+$/, "");

export interface AiAnswer {
  answer: string;
  fallback: boolean;
  reason?: "rate" | "quota" | "model" | "offline" | "free-cap" | "fair-use";
  plan?: "free" | "pro";
  limit?: number;
  remaining?: number;
  model: string | null;
  asOf: string | null;
  tickers: string[];
}

export interface Turn {
  role: "user" | "assistant";
  content: string;
}

interface Digest {
  generatedAt: string;
  pulse?: { score: number | null; label: string; components: { label: string; score: number | null }[] };
  tickers: Record<string, { name: string; price: number | null; change: number | null; rating: number | null; label: string | null; reasons: string[] }>;
  flow?: { ticker: string; text: string }[];
}

export function localAnswer(digest: Digest, question: string, hint?: string): AiAnswer {
  const known = Object.keys(digest.tickers);
  const candidates = [hint, ...[...question.matchAll(/\$?\b([A-Za-z]{1,5})\b/g)].map((match) => match[1].toUpperCase())];
  const symbols = [...new Set(candidates.filter((symbol): symbol is string => Boolean(symbol) && known.includes(symbol as string)))].slice(0, 3);
  const answer = symbols.length
    ? symbols
        .map((symbol) => {
          const row = digest.tickers[symbol];
          return `${symbol} last ${row.price ?? "n/a"} (${row.change != null ? `${row.change >= 0 ? "+" : ""}${row.change}%` : "n/a"}). Rules-based rating ${row.rating ?? "n/a"}/10 (${row.label ?? "not rated"}). ${row.reasons.slice(0, 3).map((reason) => reason.replace(/^[^:]+: /, "")).join(" ")}`;
        })
        .join("\n\n")
    : `Market Pulse ${digest.pulse?.score ?? "n/a"}/100 (${digest.pulse?.label ?? "n/a"}). ${(digest.pulse?.components ?? []).filter((component) => component.score != null).map((component) => `${component.label} ${component.score}`).join(", ")}.${digest.flow?.length ? ` Largest recent prints: ${digest.flow.slice(0, 3).map((row) => `${row.ticker} ${row.text}`).join("; ")}.` : ""}`;
  return { answer, fallback: true, reason: "offline", model: null, asOf: digest.generatedAt, tickers: symbols };
}

export async function ask(question: string, history: Turn[], ticker?: string): Promise<AiAnswer> {
  try {
    const response = await fetch(`${AI_URL}/v1/chat`, { method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ question, history, ticker }) });
    if (response.ok) {
      const body = (await response.json()) as AiAnswer;
      return { ...body, answer: body.answer.replace(/^DATA[:\s]*/i, "") };
    }
  } catch {
    // Offline or blocked: answer from the digest below.
  }
  const digest = await fetch(datasetUrl("ai-context.json"))
    .then((response) => (response.ok ? (response.json() as Promise<Digest>) : null))
    .catch(() => null);
  if (!digest) return { answer: "The analyst and the site data are both unreachable right now. Try again shortly, or open /alerts/ and /outlook/.", fallback: true, reason: "offline", model: null, asOf: null, tickers: [] };
  return localAnswer(digest, question, ticker);
}
