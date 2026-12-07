import {
  type AICapabilities,
  type AIGenerateRequest,
  type AIModelInfo,
  type AIProvider,
  type AIResult,
  generateStructuredByPrompt,
  toSystemUser,
  zodToInlineJsonSchema,
} from "@dn/ai-engine";
import type { ZodType } from "zod";
import { isElectron } from "@/adapters/electron/electron-fs";

/**
 * node-llama-cpp host adapter — the sole generative + structured lane.
 *
 * Calls `window.electronLlama.*` over the host IPC bridge.
 */

type ElectronLlama = Window["electronLlama"];

const MODELS: AIModelInfo[] = [
  {
    id: "minicpm-v-4.6-q4_k_m.gguf",
    label: "MiniCPM-V 4.6 (1B, Multimodal)",
    family: "MiniCPM-V",
    sizeLabel: "1B",
    downloadMb: 529.101504,
  },
  {
    id: "smolvlm2-2.2b-instruct-q4_k_m.gguf",
    label: "SmolVLM2 2.2B Instruct (Multimodal)",
    family: "SmolVLM2",
    sizeLabel: "2.2B",
    downloadMb: 1112.602656,
  },
  {
    id: "lfm2-5-2.6b-q4_k_m.gguf",
    label: "LFM2.5-2.6B Instruct (Q4_K_M, Liquid AI 2026)",
    family: "LFM",
    sizeLabel: "2.6B",
    downloadMb: 1674.45504,
  },
  {
    id: "granite-4.0-1b-q4_k_m.gguf",
    label: "Granite 4.0 1B Instruct (GGUF q4, Apache 2.0)",
    family: "Granite 4.0",
    sizeLabel: "1B",
    downloadMb: 1023.64544,
  },
  {
    id: "qwen3.5-4b-instruct-ud-q4_k_xl.gguf",
    label: "Qwen3.5-4B Instruct (Unsloth UD-Q4_K_XL, SQL & Tool Calling)",
    family: "Qwen3.5",
    sizeLabel: "4B",
    downloadMb: 2650,
  },
  {
    id: "qwen3-1.7b-q4_k_m.gguf",
    label: "Qwen3-1.7B Instruct (Unsloth UD-Q4_K_XL, Apache 2.0)",
    family: "Qwen3",
    sizeLabel: "1.7B",
    downloadMb: 1132.952128,
  },
  {
    id: "granite-4.1-3b-instruct-q4_k_m.gguf",
    label: "Granite 4.1 3B Instruct (GGUF q4, Apache 2.0)",
    family: "Granite 4.1",
    sizeLabel: "3B",
    downloadMb: 2099.501664,
  },
];

function bridge(): ElectronLlama | null {
  if (typeof window === "undefined") return null;
  return window.electronLlama ?? null;
}

export const llamacppProvider: AIProvider = {
  id: "llamacpp",
  label: "node-llama-cpp (offline, CPU/GPU, grammar JSON)",
  capabilities: {
    streaming: true,
    structuredNative: true,
    offline: true,
    requiresWebGPU: false,
  } satisfies AICapabilities,

  async isAvailable() {
    const api = bridge();
    if (!api || !isElectron()) return false;
    try {
      return await api.isAvailable();
    } catch {
      return false;
    }
  },

  async listModels() {
    return MODELS;
  },

  async ensureReady(model, onProgress) {
    const api = bridge();
    if (!api) return;
    const known = MODELS.some((m) => m.id === model);
    const file = known ? model : MODELS[0].id;
    onProgress?.({ status: "loading", progress: 10, message: `Loading ${file}…` });
    await api.ensureModel({ file });
    onProgress?.({ status: "ready", progress: 100 });
  },

  async generate(req: AIGenerateRequest): Promise<AIResult> {
    const api = bridge();
    if (!api) throw new Error('AI provider "llamacpp" is not available.');
    const { system, user } = toSystemUser(req);
    const started = Date.now();

    const prefix =
      req.systemPrefix && user.startsWith(req.systemPrefix) ? req.systemPrefix : undefined;
    const promptTail = prefix ? user.slice(prefix.length).replace(/^\s+/, "") : user;

    const requestId =
      globalThis.crypto?.randomUUID?.() ??
      `llama-${started}-${Math.random().toString(36).slice(2)}`;

    let unsubscribe: (() => void) | undefined;
    if (req.onToken) {
      const onToken = req.onToken;
      unsubscribe = api.onToken(requestId, (chunk) => onToken(chunk));
    }

    try {
      const result = await api.generate({
        requestId,
        system: system || undefined,
        prompt: promptTail,
        ...(prefix ? { systemPrefix: prefix } : {}),
        maxTokens: req.maxTokens ?? 512,
        temperature: req.temperature ?? 0,
        ...(req.topP !== undefined ? { topP: req.topP } : {}),
      });

      return {
        text: result.text,
        model: req.model,
        provider: "llamacpp",
        finishReason: req.signal?.aborted ? "abort" : result.finishReason,
        elapsedMs: Date.now() - started,
      };
    } finally {
      unsubscribe?.();
    }
  },

  async generateStructured<T>(req: AIGenerateRequest, schema: ZodType<T>): Promise<T> {
    const api = bridge();
    if (!api) throw new Error('AI provider "llamacpp" is not available.');

    const jsonSchema = zodToInlineJsonSchema(schema as ZodType, {
      stripAdditionalProperties: true,
    });
    if (!jsonSchema) {
      return generateStructuredByPrompt(this, req, schema);
    }

    const { system, user } = toSystemUser(req);
    const prefix =
      req.systemPrefix && user.startsWith(req.systemPrefix) ? req.systemPrefix : undefined;
    const promptTail = prefix ? user.slice(prefix.length).replace(/^\s+/, "") : user;
    const out = await api.generateStructured({
      system: system || undefined,
      prompt: promptTail,
      ...(prefix ? { systemPrefix: prefix } : {}),
      jsonSchema,
      maxTokens: req.maxTokens ?? 700,
      temperature: req.temperature ?? 0,
    });

    return schema.parse(out);
  },
};
