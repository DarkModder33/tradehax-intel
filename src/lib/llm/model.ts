/** Abliterated Qwen only. Official Instruct checkpoints are rejected. */

export interface QwenGguf {
  repo: string;
  file: string;
  quant: string;
  bytes: number;
  needsWebgpu: boolean;
}

const REPO = "mradermacher/Qwen2.5-7B-Instruct-abliterated-v2-GGUF";

/** 7B Q4_K_M is the largest abliterated Qwen that fits a GPU-backed browser. 14B needs a paid Space. */
export const QWEN_GPU: QwenGguf = {
  repo: REPO,
  file: "Qwen2.5-7B-Instruct-abliterated-v2.Q4_K_M.gguf",
  quant: "Q4_K_M",
  bytes: 4_700_000_000,
  needsWebgpu: true,
};

/** 7B Q3_K_S stays under the 4 GB WASM heap when there is no WebGPU / no COOP headers. */
export const QWEN_CPU: QwenGguf = {
  repo: REPO,
  file: "Qwen2.5-7B-Instruct-abliterated-v2.Q3_K_S.gguf",
  quant: "Q3_K_S",
  bytes: 3_500_000_000,
  needsWebgpu: false,
};

export const QWEN_MODEL_ID = "huihui-ai/Qwen2.5-7B-Instruct-abliterated-v2";
export const QWEN_N_CTX = 2048;
export const QWEN_MAX_TOKENS = 512;

export function isAbliteratedQwen(id: string): boolean {
  const blob = id.toLowerCase();
  return blob.includes("qwen") && (blob.includes("abliterated") || blob.includes("uncensored"));
}

export function assertAbliteratedQwen(id: string): void {
  if (!isAbliteratedQwen(id)) throw new Error("Refusing a censored checkpoint. Only abliterated / uncensored Qwen is allowed.");
}

export function pickQwenGguf(webgpu: boolean): QwenGguf {
  const chosen = webgpu ? QWEN_GPU : QWEN_CPU;
  assertAbliteratedQwen(`${chosen.repo}/${chosen.file}`);
  return chosen;
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function sessionId(storage: Pick<Storage, "getItem" | "setItem"> | null): string {
  const key = "tradehax.qwen.session";
  const existing = storage?.getItem(key);
  if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) return existing;
  const next = `q${crypto.randomUUID().replaceAll("-", "")}`;
  storage?.setItem(key, next);
  return next;
}
