"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { ask, type AiAnswer, type Turn } from "@/lib/ai/client";
import { cn } from "@/lib/utils";

const PROMPTS = ["What is the market telling us today?", "Why is NVDA moving?", "Which names have the strongest ratings right now?", "Where is SPY's gamma flip and what does it mean?", "Summarize the biggest options flow", "What earnings are coming up and what moves are priced?"];

type Message = Turn & { meta?: AiAnswer };

const REASON: Record<string, string> = {
  rate: "You hit the per-minute limit, so this is the rules-based answer.",
  quota: "Today's free AI budget is used up, so this is the rules-based answer. It resets at 7 PM ET.",
  model: "The model did not answer, so this is the rules-based answer.",
  offline: "The AI service was unreachable, so this answer was built in your browser from the site's data.",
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

  const send = async (text: string, hint = ticker) => {
    const question = text.trim();
    if (!question || busy) return;
    setInput("");
    setMessages((current) => [...current, { role: "user", content: question }]);
    setBusy(true);
    const answer = await ask(question, history.current.slice(-4), hint);
    history.current = [...history.current, { role: "user" as const, content: question }, { role: "assistant" as const, content: answer.answer }].slice(-8);
    setMessages((current) => [...current, { role: "assistant", content: answer.answer, meta: answer }]);
    setBusy(false);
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
              {message.meta ? (
                <div className="mt-2 border-t border-white/[0.06] pt-1.5 text-[11px] text-muted-foreground">
                  <p>{message.meta.fallback ? REASON[message.meta.reason ?? "offline"] : `Workers AI · Llama 3.1 8B · data as of ${etTime(message.meta.asOf)}`}</p>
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
