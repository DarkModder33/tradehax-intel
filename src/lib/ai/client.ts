/** Browser client for the tradehax-ai Worker, with a rules-based fallback from the published digest. */
import { datasetUrl } from "@/lib/sources/manifest";
import { authHeaders } from "@/lib/account/store";

export const AI_URL = (process.env.NEXT_PUBLIC_AI_URL ?? "https://tradehax-ai.mike-flaherty.workers.dev").replace(/\/+$/, "");

export interface AiAnswer {
  answer: string;
  fallback: boolean;
  reason?: "rate" | "quota" | "model" | "offline" | "unavailable" | "free-cap" | "fair-use" | "quota-unavailable" | "limiter-unavailable";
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

/** Bound both the network request and body read; the terminal must recover from a stalled service. */
async function fetchJson(url: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function isAnswer(value: unknown): value is AiAnswer {
  if (!value || typeof value !== "object") return false;
  const answer = value as Partial<AiAnswer>;
  return typeof answer.answer === "string" && answer.answer.trim().length > 0 &&
    typeof answer.fallback === "boolean" &&
    (answer.model === null || typeof answer.model === "string") &&
    (answer.asOf === null || typeof answer.asOf === "string") &&
    Array.isArray(answer.tickers) && answer.tickers.every((ticker) => typeof ticker === "string");
}

const unavailable = (): AiAnswer => ({
  answer: "The analyst and the site data are both unreachable right now. Try again shortly, or open /alerts/ and /outlook/.",
  fallback: true, reason: "unavailable", model: null, asOf: null, tickers: [],
});

export async function ask(question: string, history: Turn[], ticker?: string): Promise<AiAnswer> {
  try {
    const body = await fetchJson(`${AI_URL}/v1/chat`, {
      method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ question, history, ticker }),
    }, 25_000);
    if (isAnswer(body)) {
      const answer = body.answer.replace(/^DATA[:\s]*/i, "").trim();
      if (answer) return { ...body, answer };
    }
  } catch {
    // Offline, invalid response or timeout: use the published digest instead.
  }
  try {
    const digest = await fetchJson(datasetUrl("ai-context.json"), { cache: "no-cache" }, 8_000) as Digest;
    if (!digest || typeof digest.generatedAt !== "string" || !digest.tickers || typeof digest.tickers !== "object" || Array.isArray(digest.tickers)) return unavailable();
    return localAnswer(digest, question, ticker);
  } catch {
    // A corrupt or unavailable digest must not leave the terminal waiting forever.
    return unavailable();
  }
}
