import { createORPCClient } from "@orpc/client";
import { TauriLink } from "@orpc-rs/tauri";
import type { OwnerInfo } from "./bindings/OwnerInfo";

/**
 * Typed client contract matching `src-tauri/src/rpc.rs`.
 * Routes directly over Tauri IPC (`plugin:orpc|handle_rpc`) with zero HTTP overhead.
 */
export type AppRpcClient = {
  runtime: {
    getMode: () => Promise<"offline" | "online">;
    setMode: (input: { mode: "offline" | "online" }) => Promise<"offline" | "online">;
  };
  auth: {
    hasOwner: () => Promise<boolean>;
    getOwnerInfo: () => Promise<OwnerInfo>;
    isLocked: () => Promise<boolean>;
    lock: () => Promise<void>;
    logout: () => Promise<void>;
    dbStatus: () => Promise<string>;
  };
  settings: {
    get: (input: { namespace: string; key: string }) => Promise<unknown>;
    set: (input: { namespace: string; key: string; value: unknown }) => Promise<void>;
    delete: (input: { namespace: string; key: string }) => Promise<void>;
    export: (input: { namespace?: string | null }) => Promise<unknown>;
  };
  analytics: {
    getAuditLogs: (input: { limit?: number | null }) => Promise<unknown[]>;
  };
  collab: {
    status: () => Promise<unknown>;
    stop: () => Promise<unknown>;
    getHostSecret: () => Promise<string>;
    tlsStatus: () => Promise<{
      directory: string;
      has_cert: boolean;
      has_key: boolean;
      has_root_ca: boolean;
      ready: boolean;
      mkcert_on_path: boolean;
      insecure_transport_allowed: boolean;
    }>;
    provisionTls: () => Promise<unknown>;
    exportGuestTrust: () => Promise<string>;
    guestPending: () => Promise<unknown[]>;
    guestSessions: () => Promise<unknown[]>;
    guestRevoke: (input: { sub: string }) => Promise<void>;
  };
  telecomSpec: {
    load: () => Promise<unknown>;
    save: (input: { raw_yaml: string; expected_yaml: string | null }) => Promise<unknown>;
    reset: (input: { expected_yaml: string | null }) => Promise<unknown>;
  };
  voice: {
    status: () => Promise<unknown>;
  };
  sandbox: {
    status: () => Promise<unknown>;
  };
  pyodide: {
    status: () => Promise<unknown>;
    version: () => Promise<string>;
    cancel: () => Promise<void>;
  };
  fs: {
    getDataDir: () => Promise<string>;
    fileExists: (input: { file_path: string }) => Promise<boolean>;
    deleteFile: (input: { file_path: string }) => Promise<void>;
    listFiles: (input: { dir?: string | null }) => Promise<string[]>;
    listFilesRecursive: (input: { dir: string }) => Promise<string[]>;
  };
  rag: {
    search: (input: { query: string; limit?: number | null }) => Promise<unknown[]>;
    deleteDocument: (input: { doc_id: string }) => Promise<void>;
  };
  models: {
    listPresence: () => Promise<Array<{ key: string; file: string; present: boolean }>>;
    abort: (input: { request_id: string }) => Promise<boolean>;
    delete: (input: { key: string }) => Promise<void>;
  };
};

let cachedClient: AppRpcClient | null = null;

/** Returns the singleton typed oRPC client backed by Tauri IPC. */
export function getTauriRpcClient(): AppRpcClient {
  if (!cachedClient) {
    cachedClient = createORPCClient<AppRpcClient>(TauriLink());
  }
  return cachedClient;
}
