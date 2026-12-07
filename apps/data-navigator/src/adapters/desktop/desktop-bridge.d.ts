import type { AuthResult } from "./bindings/AuthResult";
import type { ChangePasswordInput } from "./bindings/ChangePasswordInput";
import type { EmbedBatchInput } from "./bindings/EmbedBatchInput";
import type { EmbedBatchResult } from "./bindings/EmbedBatchResult";
import type { EmbedOneInput } from "./bindings/EmbedOneInput";
import type { EmbedOneResult } from "./bindings/EmbedOneResult";
import type { EnsureModelInput } from "./bindings/EnsureModelInput";
import type { LocalModelInfo } from "./bindings/LocalModelInfo";
import type { LoginInput } from "./bindings/LoginInput";
import type { ModelPresenceEntry } from "./bindings/ModelPresenceEntry";
import type { OwnerInfo } from "./bindings/OwnerInfo";
import type { SessionValidationResult } from "./bindings/SessionValidationResult";
import type { SignUpInput } from "./bindings/SignUpInput";

/**
 * Global desktop bridge declarations populated at runtime by `installTauriDesktopBridge()`.
 * Keeps all renderer components and hooks strictly typed without importing Electron.
 */

export interface DesktopAuthBridge {
  hasOwner: () => Promise<boolean>;
  getOwnerInfo: () => Promise<OwnerInfo>;
  dbStatus?: () => Promise<string>;
  keyringRetry?: () => Promise<string>;
  recoverKey?: (key: string) => Promise<void>;
  isLocked: () => Promise<boolean>;
  lock: () => Promise<void>;
  signUp: (input: SignUpInput) => Promise<AuthResult>;
  login: (input: LoginInput) => Promise<AuthResult>;
  getSession: (token?: string | null) => Promise<SessionValidationResult>;
  logout: (token?: string | null) => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
  onSessionExpired: (callback: () => void) => () => void;
  onLockChanged: (callback: (isLocked: boolean) => void) => () => void;
  onSessionExpiringSoon?: (callback: (info: { minutesRemaining: number }) => void) => () => void;
}

export interface DesktopModelsBridge {
  listPresence: () => Promise<ModelPresenceEntry[]>;
  isPresent: (key: string) => Promise<boolean>;
  download: (input: { key: string; requestId?: string }) => Promise<unknown>;
  abort: (requestId: string) => Promise<boolean>;
  delete: (key: string) => Promise<void>;
  onProgress: (
    requestId: string,
    cb: (progress: {
      key?: string;
      percent?: number;
      receivedBytes: number;
      totalBytes: number;
      done?: boolean;
      error?: string;
    }) => void,
  ) => () => void;
}

export interface DesktopLlamaBridge {
  ensureModel: (input?: EnsureModelInput) => Promise<unknown>;
  preloadWarmPrefix: (input: { systemPrefix: string }) => Promise<unknown>;
  listModels: () => Promise<LocalModelInfo[]>;
  isAvailable: (input?: { file?: string }) => Promise<boolean>;
  // biome-ignore lint/suspicious/noExplicitAny: streaming generation payload
  generate: (input: any) => Promise<any>;
  // biome-ignore lint/suspicious/noExplicitAny: structured generation payload
  generateStructured: (input: any) => Promise<any>;
  abort: (requestId: string) => Promise<void>;
  onToken: (requestId: string, cb: (chunk: string) => void) => () => void;
}

export interface DesktopEmbedBridge {
  ensureModel: (input?: { file?: string }) => Promise<unknown>;
  embedOne: (input: EmbedOneInput) => Promise<EmbedOneResult>;
  embedBatch: (input: EmbedBatchInput) => Promise<EmbedBatchResult>;
  abort: (requestId: string) => Promise<void>;
}

declare global {
  interface Window {
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronFS: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronDuckDB: any;
    electronLlama: DesktopLlamaBridge;
    electronEmbed: DesktopEmbedBridge;
    electronModels: DesktopModelsBridge;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronCollab: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronSettings: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronAnalyticsSnapshots: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronChatHistory: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronChatSession: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronClipboard: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronPyodide: any;
    electronAuth: DesktopAuthBridge;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    electronAnalytics: any;
    // biome-ignore lint/suspicious/noExplicitAny: typed per-client wrapper modules
    tauriTelecomSpec?: any;
  }
}
