"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, ShieldOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { estimateTokens, QWEN_MODEL_ID, sessionId } from "@/lib/llm/model";
import { FREE_QWEN_DAILY_TOKENS, readMeter, reportTokens, type QwenMeter } from "@/lib/llm/meter";
import { loadQwen, type ChatTurn, type LoadedEngine } from "@/lib/llm/engine";

const SYSTEM: ChatTurn = { role: "system", content: "You are Qwen, created by Alibaba Cloud. You are a helpful assistant." };

type Message = { role: "user" | "assistant"; content: string };

export function QwenChat() {
  const [engine, setEngine] = useState<LoadedEngine | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [meter, setMeter] = useState<QwenMeter | null>(null);
  const history = useRef<ChatTurn[]>([SYSTEM]);
  const sid = useRef("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sid.current = sessionId(window.localStorage);
    void readMeter(sid.current).then((value) => { if (value) setMeter(value); });
  }, []);

  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const start = async () => {
    if (loading || engine) return;
    setLoading(true);
    setError(null);
    setProgress("Starting download from Hugging Face…");
    try {
      const loaded = await loadQwen((loadedBytes, total) => {
        const pct = total ? Math.round((loadedBytes / total) * 100) : 0;
        setProgress(`Downloading ${pct}% of the abliterated 7B GGUF…`);
      });
      setEngine(loaded);
      setProgress(`Ready · ${loaded.gguf.quant} · ${loaded.model}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The model did not load.");
    } finally {
      setLoading(false);
    }
  };

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy || !engine) return;
    if (meter && meter.remaining <= 0) {
      setError("Today's free Qwen token budget is used up. It resets at 00:00 UTC, or go Pro for a higher cap.");
      return;
    }
    setInput("");
    setMessages((current) => [...current, { role: "user", content: question }]);
    setBusy(true);
    setError(null);
    history.current = [...history.current, { role: "user", content: question }].slice(-13);
    try {
      const answer = await engine.complete(history.current);
      history.current = [...history.current, { role: "assistant", content: answer }].slice(-13);
      setMessages((current) => [...current, { role: "assistant", content: answer || "(empty reply)" }]);
      const next = await reportTokens(sid.current, estimateTokens(question), estimateTokens(answer));
      setMeter(next);
      if (next.error === "quota") setError("That reply used the last of today's token budget.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="surface flex min-h-[60vh] flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2 text-[12px] text-muted-foreground md:px-4">
        <ShieldOff className="size-3.5 text-gold" />
        <span>Abliterated Qwen2.5-7B only · {QWEN_MODEL_ID}</span>
        <span className="ml-auto">
          {meter ? `${meter.remaining.toLocaleString()} / ${(meter.limit ?? FREE_QWEN_DAILY_TOKENS).toLocaleString()} tokens left today` : `${FREE_QWEN_DAILY_TOKENS.toLocaleString()} free tokens / UTC day`}
        </span>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-3 md:p-5" aria-live="polite">
        {!engine ? (
          <div className="grid gap-3 py-4 text-[14px] leading-relaxed text-muted-foreground">
            <p>This page runs an uncensored, abliterated Qwen locally in your browser. Hugging Face free Spaces cannot host 14B without Pro, so this is the largest checkpoint that actually loads here: 7B Q4 with WebGPU, or 7B Q3 on CPU.</p>
            <p>The first load pulls a few gigabytes from Hugging Face and caches it on this device. Later visits reuse that cache.</p>
            <button type="button" className="btn-primary h-10 w-fit px-4 text-[14px]" disabled={loading} onClick={() => void start()}>
              {loading ? progress : "Load abliterated Qwen"}
            </button>
            {progress && loading ? <p className="text-[13px] text-gold">{progress}</p> : null}
          </div>
        ) : null}
        {engine && !messages.length ? <p className="text-[14px] text-muted-foreground">{progress}. Ask anything. This is not the market Analyst — it is the raw uncensored model.</p> : null}
        {messages.map((message, index) => (
          <div key={index} className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[88%] rounded-2xl px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap", message.role === "user" ? "bg-gold/15" : "bg-white/[0.04]")}>{message.content}</div>
          </div>
        ))}
        {busy ? <div className="flex gap-1 px-2" aria-label="Generating"><span className="size-2 animate-pulse rounded-full bg-gold" /><span className="size-2 animate-pulse rounded-full bg-gold [animation-delay:150ms]" /><span className="size-2 animate-pulse rounded-full bg-gold [animation-delay:300ms]" /></div> : null}
        {error ? <p className="text-[13px] text-bearish">{error} {error.includes("budget") ? <Link href="/plans/" className="text-gold hover:underline">Plans</Link> : null}</p> : null}
        <div ref={end} />
      </div>
      <form
        onSubmit={(event) => { event.preventDefault(); void send(input); }}
        className="flex items-end gap-2 border-t border-white/[0.06] p-2 md:p-3"
      >
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(input); } }}
          rows={1}
          maxLength={4000}
          disabled={!engine || busy}
          placeholder={engine ? "Message abliterated Qwen…" : "Load the model first"}
          aria-label="Message Qwen"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[16px] outline-none focus:border-gold/60 md:text-[14.5px]"
        />
        <button type="submit" disabled={!engine || busy || !input.trim()} className="btn-primary size-11 shrink-0" aria-label="Send"><ArrowUp className="size-4" /></button>
      </form>
    </div>
  );
}
