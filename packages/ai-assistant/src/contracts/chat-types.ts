/**
 * Portable chat transport value types and errors shared by the Moudir chat
 * store, the host transports and their adapters. Shapes mirror the persisted
 * `chat.db` rows and the live chat-session IPC payloads — do not change them
 * without a data migration.
 */

export type ChatRole = "user" | "assistant" | "tool";

export type ChatSessionRole = ChatRole;

export interface ConversationMeta {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
  datasetId: string | null;
  model: string | null;
  messageCount: number;
}

export interface ChatMessageRow {
  id: string;
  conversationId: string;
  role: ChatRole;
  content: string;
  parts: unknown;
  createdAt: number;
}

export interface ChatSearchHit {
  messageId: string;
  conversationId: string;
  role: string;
  snippet: string;
  source: "fts" | "semantic";
}

export interface ChatToolEvent {
  /** Identifies one invocation across start, completion and final results. */
  callId?: string;
  name: string;
  params: unknown;
  resultSummary: string;
  result?: string;
  durationMs: number;
  failed?: boolean;
  /** Start events carry no result yet. */
  started?: boolean;
}

export interface ChatPromptResult {
  text: string;
  toolEvents: ChatToolEvent[];
}

export interface OpenChatSessionInput {
  conversationId: string;
  modelFile?: string;
  systemPrompt?: string;
  history?: Array<{ role: ChatSessionRole; content: string; parts?: unknown }>;
}

export interface SendChatPromptInput {
  conversationId: string;
  text: string;
  datasetId?: string | null;
  reportContext?: string | null;
  onToken?: (chunk: string) => void;
  onReasoning?: (chunk: string) => void;
  onTool?: (event: ChatToolEvent) => void;
  signal?: AbortSignal;
}

/**
 * Thrown by session transports when the runtime rejects because no usable
 * local model is ready, so the UI can route to the model-download dialog
 * instead of the generic error surface.
 */
export class ChatModelUnavailableError extends Error {
  readonly code = "E_MODEL_UNAVAILABLE" as const;
  constructor(message: string) {
    super(message);
    this.name = "ChatModelUnavailableError";
  }
}

/**
 * Thrown when a chat capability is used before the host injected the port that
 * provides it (plain web, SSR, tests without an installed host).
 */
export class MoudirChatHostUnavailableError extends Error {
  readonly code = "E_HOST_UNAVAILABLE" as const;
  constructor(readonly port: string) {
    super(`Moudir chat host port "${port}" is not configured.`);
    this.name = "MoudirChatHostUnavailableError";
  }
}
