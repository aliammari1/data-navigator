import type {
  ChatMessageRow,
  ChatPromptResult,
  ChatRole,
  ChatSearchHit,
  ConversationMeta,
  OpenChatSessionInput,
  SendChatPromptInput,
} from "./chat-types.js";

/** Live per-conversation chat runtime (streaming turns, titles, follow-ups). Rust owns the tool loop. */
export interface ChatSessionTransport {
  /** True when the live chat runtime is reachable in this host. */
  isAvailable(): boolean;
  openSession(input: OpenChatSessionInput): Promise<{ model: string; reused: boolean } | null>;
  sendPrompt(input: SendChatPromptInput): Promise<ChatPromptResult>;
  preloadPrompt(conversationId: string, text: string): Promise<void>;
  getSessionHistory(conversationId: string): Promise<unknown[]>;
  generateTitle(conversationId: string): Promise<string | null>;
  suggestFollowUps(conversationId: string): Promise<string[]>;
  disposeSession(conversationId: string): Promise<void>;
}

/** Durable conversation + message storage (`chat.db`). Reads degrade to empty when unavailable. */
export interface ChatHistoryTransport {
  canPersist(): boolean;
  createConversation(input: {
    id: string;
    title: string;
    datasetId?: string | null;
    model?: string | null;
  }): Promise<ConversationMeta | null>;
  listConversations(input?: { limit?: number; search?: string }): Promise<ConversationMeta[]>;
  renameConversation(id: string, title: string): Promise<void>;
  setConversationPinned(id: string, pinned: boolean): Promise<void>;
  setConversationModel(id: string, model: string | null): Promise<void>;
  deleteConversation(id: string): Promise<void>;
  appendMessage(input: {
    conversationId: string;
    role: ChatRole;
    content: string;
    parts?: unknown;
  }): Promise<ChatMessageRow | null>;
  getMessages(conversationId: string, limit?: number): Promise<ChatMessageRow[]>;
  searchMessages(input: {
    query: string;
    limit?: number;
    conversationId?: string;
  }): Promise<ChatSearchHit[]>;
}

/**
 * Verified operations-chat command surface (scope, investigations, briefs,
 * saved analyses, refresh). Command names, payloads and revision/conflict
 * semantics are owned by the host runtime and must stay unchanged.
 */
export interface OperationsCommandInvoker {
  isAvailable(): boolean;
  invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
}

/** Precomputed report analytics injected into a turn as evidence. */
export interface ReportContextSource {
  loadReportContext(datasetId: string | null): Promise<string | null>;
}

export type OfficeExportKind = "xlsx" | "pptx" | "docx" | "pdf" | "report";

export interface OfficeExportPlacement {
  exportId: string;
  name: string;
  /** Source export format; HTML briefs are placed with kind "report". */
  format: "xlsx" | "pptx" | "docx" | "pdf" | "html";
  /** Desktop file kind: "report" for HTML briefs. */
  kind: OfficeExportKind;
  size: number;
  dataUrl: string;
}

/** Places a generated Office/PDF document in the host workspace. */
export interface OfficeExportPort {
  /** Builds the data URL for binary Office formats. */
  toDataUrl(bytes: Uint8Array, format: "xlsx" | "pptx" | "docx"): string;
  /** Adds the file to the host workspace (catalog, canvas) and returns its file id. */
  placeExport(input: OfficeExportPlacement): string;
}

/** Narrow host environment the chat store needs besides the transports. */
export interface ChatHostEnvironment {
  /** Dataset the turn should target when the caller passes none. */
  resolveDefaultDatasetId(): string | null;
  getActiveDatasetId(): string | null;
  setActiveDataset(datasetId: string): void;
  notify(
    level: "success" | "info" | "warning" | "error",
    title: string,
    options?: {
      id?: string;
      description?: string;
      action?: { label: string; onClick: () => void };
    },
  ): void;
  showModelRequiredDialog(reason: string): void;
  readSetting(namespace: string, key: string): Promise<string | null>;
}

export interface MoudirChatHostPorts {
  chatSession: ChatSessionTransport;
  chatHistory: ChatHistoryTransport;
  operations: OperationsCommandInvoker;
  reportContext: ReportContextSource;
  officeExport: OfficeExportPort;
  environment: ChatHostEnvironment;
}
