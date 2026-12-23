"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { ask, type AiAnswer, type Turn } from "@/lib/ai/client";
import { cn } from "@/lib/utils";
import { FREE_AI_DAILY, TRIAL_DAYS } from "@/lib/account/plans";
import { usePlan } from "@/components/account/use-plan";

const PROMPTS = ["What is the market telling us today?", "Why is NVDA moving?", "Which names have the strongest ratings right now?", "Where is SPY's gamma flip and what does it mean?", "Summarize the biggest options flow", "What earnings are coming up and what moves are priced?"];

type Message = Turn & { meta?: AiAnswer };

const REASON: Record<string, string> = {
  rate: "You hit the per-minute limit, so this is the rules-based answer.",
  quota: "Today's free AI budget is used up, so this is the rules-based answer. It resets at midnight UTC.",
  model: "The model did not answer, so this is the rules-based answer. The inference attempt counts toward the daily allowance.",
  "quota-unavailable": "Usage accounting is temporarily unavailable, so this answer is rules-based.",
  "limiter-unavailable": "The rate limiting service is temporarily unavailable, so this answer is rules-based.",
  unavailable: "Neither the AI service nor the published digest could provide a usable answer.",
  offline: "The AI service was unreachable, so this answer was built in your browser from the site's data.",
  "free-cap": `That's your ${FREE_AI_DAILY} free AI answers for today, so this is the rules-based answer. More tomorrow, or go Pro for a higher allowance.`,
  "fair-use": "You've reached today's fair-use limit, so this is the rules-based answer. It resets at midnight UTC.",
};

const etTime = (iso: string | null) => (iso ? `${new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ET` : "n/a");

export function Terminal() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [ticker, setTicker] = useState<string | undefined>();
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const history = useRef<Turn[]>([]);
  const inFlight = useRef(false);
  const plan = usePlan();
  const [left, setLeft] = useState<number | null>(null);

  const send = async (text: string, hint = ticker) => {
    const question = text.trim();
    if (!question || inFlight.current) return;
    inFlight.current = true;
    setInput("");
    setMessages((current) => [...current, { role: "user", content: question }]);
    setBusy(true);
    try {
      const answer = await ask(question, history.current.slice(-4), hint);
      if (typeof answer.remaining === "number" && answer.plan !== "pro") setLeft(answer.remaining);
      if (answer.reason === "free-cap") setLeft(0);
      history.current = [...history.current, { role: "user" as const, content: question }, { role: "assistant" as const, content: answer.answer }].slice(-8);
      setMessages((current) => [...current, { role: "assistant", content: answer.answer, meta: answer }]);
    } catch {
      setMessages((current) => [...current, { role: "assistant", content: "The analyst could not complete this request. Please try again." }]);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const t = params.get("t")?.toUpperCase() || undefined;
    const timer = window.setTimeout(() => {
      if (t) setTicker(t);
      if (q) void send(q, t);
    }, 0);
    return () => window.clearTimeout(timer);
    // Runs once on mount with the query string.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  return (
    <div className="surface flex min-h-[60vh] flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto p-3 md:p-5" aria-live="polite">
        {!messages.length ? (
          <div className="grid gap-4 py-4">
            <div className="flex items-center gap-2 text-[14px] text-muted-foreground"><Sparkles className="size-4 shrink-0 text-gold" />Ask about any covered ticker, the Market Pulse, gamma, flow or earnings. Answers come only from this site&apos;s data.</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {PROMPTS.map((prompt) => (
                <button key={prompt} type="button" onClick={() => void send(prompt)} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left text-[13.5px] hover:border-gold/40 hover:bg-white/[0.05]">{prompt}</button>
              ))}
            </div>
          </div>
        ) : null}
        {messages.map((message, index) => (
          <div key={index} className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[88%] rounded-2xl px-4 py-2.5 text-[14.5px] leading-relaxed", message.role === "user" ? "bg-gold/15 text-foreground" : "bg-white/[0.04]")}>
              <p className="whitespace-pre-wrap">{message.content}</p>
              {message.meta?.reason === "free-cap" ? (
                <Link href="/plans/?f=ai-unlimited" className="btn-primary mt-2 h-9 px-3 text-[13px]" data-cta="ai-upgrade">Unlimited answers with Pro: {TRIAL_DAYS}-day free trial</Link>
              ) : null}
              {message.meta ? (
                <div className="mt-2 border-t border-white/[0.06] pt-1.5 text-[11px] text-muted-foreground">
                  <p>{message.meta.fallback ? REASON[message.meta.reason ?? "offline"] : `Workers AI · ${message.meta.model?.includes("70b") ? "Llama 3.3 70B" : "Llama 3.1 8B"} · data as of ${etTime(message.meta.asOf)}`}</p>
                  {message.meta.tickers.length ? (
                    <p className="mt-1 flex flex-wrap gap-2">{message.meta.tickers.map((symbol) => <Link key={symbol} href={`/ticker/${symbol}/`} className="text-gold hover:underline">{symbol} page →</Link>)}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {busy ? <div className="flex gap-1 px-2" aria-label="Thinking"><span className="size-2 animate-pulse rounded-full bg-gold" /><span className="size-2 animate-pulse rounded-full bg-gold [animation-delay:150ms]" /><span className="size-2 animate-pulse rounded-full bg-gold [animation-delay:300ms]" /></div> : null}
        <div ref={end} />
      </div>
      {plan !== "pro" ? (
        <p className="border-t border-white/[0.06] px-3 pt-2 text-[11.5px] text-muted-foreground md:px-4" data-testid="ai-allowance">
          {left == null ? `Free plan: ${FREE_AI_DAILY} AI answers a day.` : `${left} of ${FREE_AI_DAILY} free AI answers left today.`}{" "}
          <Link href="/plans/?f=ai-unlimited" className="text-gold hover:underline">Go unlimited with Pro</Link>
        </p>
      ) : null}
      <form onSubmit={(event) => { event.preventDefault(); void send(input); }} className="flex items-end gap-2 border-t border-white/[0.06] p-2 md:p-3">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(input); } }}
          rows={1}
          maxLength={600}
          placeholder="Ask the analyst… e.g. why is TSLA up?"
          aria-label="Ask the AI analyst"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[16px] outline-none focus:border-gold/60 md:text-[14.5px]"
        />
        <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="btn-primary size-11 shrink-0 p-0 disabled:opacity-40"><ArrowUp className="size-5" /></button>
      </form>
    </div>
  );
}
