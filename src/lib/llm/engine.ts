import { LoggerWithoutDebug, Wllama } from "@wllama/wllama";
import WasmFromCDN from "@wllama/wllama/esm/wasm-from-cdn.js";
import { QWEN_MAX_TOKENS, QWEN_MODEL_ID, QWEN_N_CTX, pickQwenGguf, type QwenGguf } from "./model";

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LoadedEngine {
  gguf: QwenGguf;
  model: string;
  complete: (messages: ChatTurn[]) => Promise<string>;
}

export async function loadQwen(onProgress: (loaded: number, total: number) => void, gpu = typeof navigator !== "undefined" && Boolean((navigator as Navigator & { gpu?: unknown }).gpu)): Promise<LoadedEngine> {
  const gguf = pickQwenGguf(gpu);
  const wllama = new Wllama(WasmFromCDN, { logger: LoggerWithoutDebug });
  await wllama.loadModelFromHF(
    { repo: gguf.repo, file: gguf.file },
    {
      n_ctx: QWEN_N_CTX,
      n_gpu_layers: gpu ? 99 : 0,
      n_threads: 1,
      progressCallback: ({ loaded, total }: { loaded: number; total: number }) => onProgress(loaded, total),
    },
  );
  return {
    gguf,
    model: QWEN_MODEL_ID,
    complete: async (messages) => {
      const response = await wllama.createChatCompletion({
        messages,
        max_tokens: QWEN_MAX_TOKENS,
        temperature: 0.7,
        top_p: 0.9,
      });
      return response.choices?.[0]?.message?.content ?? "";
    },
  };
}
