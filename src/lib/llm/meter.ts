import { API_URL, authHeaders } from "@/lib/account/store";
import { QWEN_MODEL_ID } from "./model";

export const FREE_QWEN_DAILY_TOKENS = 25_000;

export interface QwenMeter {
  used: number;
  limit: number;
  remaining: number;
  plan?: "free" | "pro";
  error?: string;
}

export async function readMeter(session: string): Promise<QwenMeter | null> {
  try {
    const response = await fetch(`${API_URL}/v1/qwen/usage?session=${encodeURIComponent(session)}`, { headers: authHeaders(), cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as QwenMeter;
  } catch {
    return null;
  }
}

export async function reportTokens(session: string, promptTokens: number, completionTokens: number): Promise<QwenMeter> {
  try {
    const response = await fetch(`${API_URL}/v1/qwen/usage`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ session, model: QWEN_MODEL_ID, prompt_tokens: promptTokens, completion_tokens: completionTokens }),
    });
    const body = (await response.json()) as QwenMeter & { error?: string };
    if (response.status === 402) return { used: body.used ?? 0, limit: body.limit ?? FREE_QWEN_DAILY_TOKENS, remaining: 0, plan: body.plan, error: "quota" };
    if (!response.ok) return { used: 0, limit: FREE_QWEN_DAILY_TOKENS, remaining: FREE_QWEN_DAILY_TOKENS, error: body.error };
    return body;
  } catch {
    return { used: 0, limit: FREE_QWEN_DAILY_TOKENS, remaining: FREE_QWEN_DAILY_TOKENS, error: "offline" };
  }
}
