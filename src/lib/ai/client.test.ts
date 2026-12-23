import { afterEach, describe, expect, it, vi } from "vitest";
import { ask } from "./client";

const digest = { generatedAt: "2026-12-23T12:00:00Z", tickers: { SPY: { name: "SPY", price: 600, change: 0, rating: 5, label: "mixed", reasons: ["Signal: mixed"] } } };
const answer = { answer: "DATA: Valid answer", fallback: false, model: "test", asOf: digest.generatedAt, tickers: ["SPY"] };

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("AI browser fallback", () => {
  it("accepts a complete answer without a second fetch", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(answer));
    vi.stubGlobal("fetch", fetcher);
    expect(await ask("SPY?", [])).toEqual({ ...answer, answer: "Valid answer" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("falls back if the worker returns an invalid answer", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ answer: "Missing metadata" })).mockResolvedValueOnce(Response.json(digest));
    vi.stubGlobal("fetch", fetcher);
    expect(await ask("SPY?", [])).toMatchObject({ fallback: true, reason: "offline", tickers: ["SPY"], asOf: digest.generatedAt });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("falls back after timeout instead of leaving the UI spinning", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("timed out")), { once: true });
    })).mockResolvedValueOnce(Response.json(digest));
    vi.stubGlobal("fetch", fetcher);
    const result = ask("SPY?", []);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await result).toMatchObject({ fallback: true, reason: "offline" });
  });

  it("returns an unavailable message if the fallback digest is malformed, including invalid ticker records", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("", { status: 503 })).mockResolvedValueOnce(Response.json({ ...digest, tickers: { SPY: null } }));
    vi.stubGlobal("fetch", fetcher);
    expect(await ask("SPY?", [])).toMatchObject({ fallback: true, reason: "unavailable", tickers: [], asOf: null });
  });
});
