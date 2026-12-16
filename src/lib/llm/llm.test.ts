import { describe, expect, it } from "vitest";
import { assertAbliteratedQwen, estimateTokens, isAbliteratedQwen, pickQwenGguf, QWEN_CPU, QWEN_GPU, QWEN_MODEL_ID, sessionId } from "./model";

describe("abliterated Qwen lock", () => {
  it("accepts only uncensored Qwen ids and files", () => {
    expect(isAbliteratedQwen(QWEN_MODEL_ID)).toBe(true);
    expect(isAbliteratedQwen(`${QWEN_GPU.repo}/${QWEN_GPU.file}`)).toBe(true);
    expect(isAbliteratedQwen("Qwen/Qwen2.5-7B-Instruct")).toBe(false);
    expect(isAbliteratedQwen("meta-llama/Llama-3-8B-Instruct")).toBe(false);
    expect(() => assertAbliteratedQwen("Qwen/Qwen2.5-14B-Instruct")).toThrow(/abliterated/);
  });

  it("picks 7B Q4 when WebGPU is present and 7B Q3 under the WASM heap otherwise", () => {
    expect(pickQwenGguf(true).quant).toBe("Q4_K_M");
    expect(pickQwenGguf(false).file).toBe(QWEN_CPU.file);
    expect(pickQwenGguf(false).bytes).toBeLessThan(4_000_000_000);
  });

  it("estimates tokens and persists a session id", () => {
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcdefgh")).toBe(2);
    const mem = new Map<string, string>();
    const storage = { getItem: (key: string) => mem.get(key) ?? null, setItem: (key: string, value: string) => void mem.set(key, value) };
    const first = sessionId(storage);
    expect(first.startsWith("q")).toBe(true);
    expect(sessionId(storage)).toBe(first);
  });
});
