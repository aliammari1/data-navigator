/**
 * Unified, pluggable, offline-first AI provider adapter layer.
 */

export {
  type AIAbortSignal,
  type AICapabilities,
  type AIGenerateRequest,
  type AIMessage,
  type AIModelInfo,
  type AIProgress,
  type AIProvider,
  AIProviderError,
  type AIResult,
  type AIRole,
  type AIStatus,
  AIUnavailableError,
  type ProviderId,
} from "@dn/ai-engine";
export { pickDefaultProvider } from "./registry";
export { useAIRuntimeStore } from "./store";
export { useAI } from "./use-ai";
