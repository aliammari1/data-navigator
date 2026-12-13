import {
  ChatModelUnavailableError,
  type ChatPromptResult,
  type ChatToolEvent,
  type OpenChatSessionInput,
  parsePlaybookSlashCommand,
  type SendChatPromptInput,
} from "@dn/ai-assistant";
import {
  createRendererTextChunkNormalizer,
  normalizeCompleteStreamText,
} from "./stream-text-adapter";

export {
  ChatModelUnavailableError,
  type ChatPromptResult,
  type ChatToolEvent,
  type OpenChatSessionInput,
};

/**
 * Renderer-safe client for the Moudir chat-session bridge — the live
 * per-conversation LlamaChatSession runtime in the Tauri main process.
 * Talks to `window.desktopChatSession` (Tauri IPC bridge.ts, backed by
 * src-tauri/src/chat.rs).
 *
 * Contract (deliberately asymmetric, unlike chat-history-adapter.ts):
 * - `sendChatPrompt` THROWS a clear error when the bridge is absent — the UI
 *   must know chat is desktop-only and say so, not silently do nothing.
 * - When the IPC rejects because no offline model is loaded / downloadable
 *   (matches: `Missing GGUF model…`, `no offline model is ready…`,
 *   `AI provider "…" is not available…`), both `openChatSession` and
 *   `sendChatPrompt` throw a `ChatModelUnavailableError` so the UI can
 *   surface the existing global `ModelRequiredDialog` instead of a raw
 *   stack-trace bubble. The `chat:open` channel can reject before
 *   `chat:prompt` is even reached, so both need the same translation.
 *   AbortError is preserved as-is.
 * - lifecycle helpers (dispose/preload) are null-safe no-ops, and read helpers
 *   return safe empty defaults, so cleanup paths never need guards.
 */

/** Patterns the IPC layer uses to say "no local model is ready". */
const MODEL_UNAVAILABLE_PATTERNS: readonly RegExp[] = [
  /Missing GGUF model/i,
  /Incompatible GGUF tokenizer/i,
  /no offline model is ready/i,
  /No GGUF model/i,
  /AI provider "[^"]+" is not available/i,
];

function isModelUnavailableMessage(message: string): boolean {
  for (const pattern of MODEL_UNAVAILABLE_PATTERNS) {
    if (pattern.test(message)) return true;
  }
  return false;
}

async function callIpc<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : typeof error === "string" ? error : null;
    if (message !== null && isModelUnavailableMessage(message)) {
      throw new ChatModelUnavailableError(message);
    }
    throw error;
  }
}

interface DesktopChatSessionBridge {
  open(input: OpenChatSessionInput): Promise<{ model: string; reused: boolean }>;
  prompt(input: {
    conversationId: string;
    text: string;
    datasetId?: string | null;
    reportContext?: string | null;
    requestId?: string;
    playbook?: string;
  }): Promise<ChatPromptResult>;
  abort(requestId: string): Promise<boolean>;
  preload(input: { conversationId: string; text: string }): Promise<void>;
  history(conversationId: string): Promise<unknown[]>;
  title(conversationId: string): Promise<string>;
  followUps(conversationId: string): Promise<string[]>;
  dispose(conversationId: string): Promise<boolean>;
  onToken(requestId: string, callback: (chunk: string) => void): () => void;
  onReasoning?(requestId: string, callback: (chunk: string) => void): () => void;
  onTool(requestId: string, callback: (event: ChatToolEvent) => void): () => void;
  ready?(): Promise<void>;
}

function bridge(): DesktopChatSessionBridge | null {
  if (typeof window === "undefined") return null;
  return window.desktopChatSession ?? null;
}

/** True when the live chat runtime is reachable (renderer inside Tauri). */
export function canUseChatSession(): boolean {
  return bridge() !== null;
}

function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function abortError(): Error {
  const error = new Error("Chat prompt aborted");
  error.name = "AbortError";
  return error;
}

/** Open (or rehydrate) a conversation's live session. Null when bridge absent. */
export async function openChatSession(
  input: OpenChatSessionInput,
): Promise<{ model: string; reused: boolean } | null> {
  const api = bridge();
  if (!api) return null;
  return callIpc(() => api.open(input));
}

/**
 * One chat turn with live token + tool streaming and abort support. Generates
 * the requestId, wires the subscriptions, and tears everything down when the
 * prompt settles. Throws when the Tauri bridge is absent — Moudir chat only
 * exists in the desktop app.
 */
export async function sendChatPrompt(input: SendChatPromptInput): Promise<ChatPromptResult> {
  const api = bridge();
  if (!api) {
    throw new Error(
      "Le chat Moudir nécessite l'application de bureau — le pont Tauri (desktopChatSession) est absent.",
    );
  }
  if (input.signal?.aborted) throw abortError();

  const requestId = newRequestId();
  const unsubscribers: Array<() => void> = [];
  const tokenStream = input.onToken ? createRendererTextChunkNormalizer(input.onToken) : null;
  if (tokenStream) {
    unsubscribers.push(api.onToken(requestId, (chunk) => tokenStream.push(chunk)));
  }
  if (input.onReasoning && api.onReasoning) {
    unsubscribers.push(api.onReasoning(requestId, input.onReasoning));
  }
  if (input.onTool) unsubscribers.push(api.onTool(requestId, input.onTool));

  const onAbort = (): void => {
    void api.abort(requestId);
  };
  input.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    if (api.ready) {
      await api.ready();
      if (input.signal?.aborted) throw abortError();
    }
    // Leading playbook slash commands (/bilan, /ecarts, ...) route to the
    // Rust playbook path: skill preload + tool restriction. The remainder
    // becomes the user text; a bare command keeps its full text so the
    // model never receives an empty user turn.
    const parsedPlaybook = parsePlaybookSlashCommand(input.text);
    const result = await callIpc(() =>
      api.prompt({
        conversationId: input.conversationId,
        text: parsedPlaybook?.prompt ? parsedPlaybook.prompt : input.text,
        datasetId: input.datasetId,
        reportContext: input.reportContext,
        requestId,
        ...(parsedPlaybook ? { playbook: parsedPlaybook.playbook } : {}),
      }),
    );
    return {
      ...result,
      text: normalizeCompleteStreamText(result.text),
    };
  } finally {
    tokenStream?.flush();
    input.signal?.removeEventListener("abort", onAbort);
    for (const unsubscribe of unsubscribers) unsubscribe();
  }
}

/** Pre-evaluate a drafted prompt into the session's KV cache. No-op sans bridge. */
export async function preloadChatPrompt(conversationId: string, text: string): Promise<void> {
  await bridge()?.preload({ conversationId, text });
}

/** Model-side history snapshot (ChatHistoryItem[]). Empty when bridge absent. */
export async function getChatSessionHistory(conversationId: string): Promise<unknown[]> {
  const api = bridge();
  if (!api) return [];
  return api.history(conversationId);
}

/** Auto-title side-call. Null when bridge absent. */
export async function generateChatTitle(conversationId: string): Promise<string | null> {
  const api = bridge();
  if (!api) return null;
  return api.title(conversationId);
}

/** Suggested follow-up questions side-call. Empty when bridge absent. */
export async function suggestChatFollowUps(conversationId: string): Promise<string[]> {
  const api = bridge();
  if (!api) return [];
  return api.followUps(conversationId);
}

/** Dispose the conversation's live session. No-op sans bridge. */
export async function disposeChatSession(conversationId: string): Promise<void> {
  await bridge()?.dispose(conversationId);
}
