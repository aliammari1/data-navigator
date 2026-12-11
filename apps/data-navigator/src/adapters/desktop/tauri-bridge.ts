import type { ChatToolEvent } from "@dn/ai-assistant";
import { invoke as rawInvoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getTauriRpcClient } from "./orpc-client";

/**
 * Normalizes Tauri v2 IPC rejections (which arrive as plain strings from Rust
 * `Result<T, String>` commands) into real `Error` instances so standard
 * `error instanceof Error` checks work uniformly across the renderer.
 */
async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await rawInvoke<T>(cmd, args);
  } catch (err) {
    if (err instanceof Error) throw err;
    throw new Error(typeof err === "string" ? err : String(err));
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Installs the Tauri v2 IPC bridge onto `window` when running inside the Tauri desktop shell.
 * Keeps all renderer components, hooks, and stores talking to the native Rust backend via
 * Tauri `invoke()` with zero Electron dependency.
 */
export function installTauriDesktopBridge(): void {
  if (!isTauriRuntime()) return;
  const win = window as unknown as Record<string, unknown>;
  if (win.__DN_TAURI_BRIDGE_INSTALLED__) return;
  win.__DN_TAURI_BRIDGE_INSTALLED__ = true;

  const rpc = getTauriRpcClient();

  win.desktopRuntime = {
    getMode: () => rpc.runtime.getMode(),
    setMode: (mode: "offline" | "online") => rpc.runtime.setMode({ mode }),
  };

  win.desktopAuth = {
    hasOwner: () => rpc.auth.hasOwner(),
    getOwnerInfo: () => rpc.auth.getOwnerInfo(),
    dbStatus: () => rpc.auth.dbStatus(),
    vaultRetry: () => invoke<string>("vault_retry"),
    recoverKey: (key: string) => invoke<void>("auth_recover_key", { key }),
    isLocked: () => rpc.auth.isLocked(),
    lock: () => rpc.auth.lock(),
    signUp: (input: { name: string; email: string; password: string }) =>
      invoke("auth_sign_up", { input }),
    login: (input: { email: string; password: string }) => invoke("auth_login", { input }),
    getSession: () => invoke("auth_get_session"),
    logout: () => rpc.auth.logout(),
    changePassword: (input: { currentPassword: string; newPassword: string }) =>
      invoke<void>("auth_change_password", { input }),
    onLockChanged: (callback: (isLocked: boolean) => void) => {
      let unlisten: (() => void) | null = null;
      void listen<boolean>("auth:lock-changed", (e) => callback(Boolean(e.payload))).then((fn) => {
        unlisten = fn;
      });
      return () => {
        unlisten?.();
      };
    },
    onSessionExpired: (callback: () => void) => {
      let unlisten: (() => void) | null = null;
      void listen("auth:session-expired", () => callback()).then((fn) => {
        unlisten = fn;
      });
      return () => {
        unlisten?.();
      };
    },
    onSessionExpiringSoon: (callback: (info: { minutesRemaining: number }) => void) => {
      let unlisten: (() => void) | null = null;
      void listen<{ minutesRemaining: number }>("auth:session-expiring-soon", (e) =>
        callback(e.payload),
      ).then((fn) => {
        unlisten = fn;
      });
      return () => {
        unlisten?.();
      };
    },
  };

  win.desktopSettings = {
    get: (namespace: string, key: string) => rpc.settings.get({ namespace, key }),
    set: (namespace: string, key: string, value: unknown) =>
      rpc.settings.set({ namespace, key, value }),
    delete: (namespace: string, key: string) => rpc.settings.delete({ namespace, key }),
    export: (namespace?: string) => rpc.settings.export({ namespace: namespace ?? null }),
  };

  win.desktopAnalytics = {
    recordAudit: (input: unknown) => invoke("analytics_record_audit", { input }),
    getAuditLogs: (limit?: number) => rpc.analytics.getAuditLogs({ limit: limit ?? null }),
  };

  win.desktopChatHistory = {
    create: (input?: {
      id?: string;
      title?: string;
      datasetId?: string | null;
      model?: string | null;
    }) =>
      invoke("chat_history_create", {
        id: input?.id ?? null,
        title: input?.title ?? null,
        datasetId: input?.datasetId ?? null,
        model: input?.model ?? null,
      }),
    list: (input?: { limit?: number; search?: string }) =>
      invoke("chat_history_list", { limit: input?.limit ?? null, search: input?.search ?? null }),
    rename: (id: string, title: string) => invoke<void>("chat_history_rename", { id, title }),
    pin: (id: string, pinned: boolean) => invoke<void>("chat_history_pin", { id, pinned }),
    setModel: (id: string, model: string | null) =>
      invoke<void>("chat_history_set_model", { id, model }),
    delete: (idOrInput: string | { id: string }) => {
      const id = typeof idOrInput === "string" ? idOrInput : idOrInput.id;
      return invoke<void>("chat_history_delete", { id });
    },
    appendMessage: (input: { conversationId: string; role: string; content: string }) =>
      invoke("chat_history_append_message", input),
    messages: (conversationIdOrInput: string | { conversationId: string }, _limit?: number) => {
      const conversationId =
        typeof conversationIdOrInput === "string"
          ? conversationIdOrInput
          : conversationIdOrInput.conversationId;
      return invoke("chat_history_messages", { conversationId });
    },
    searchMessages: (input: { query: string; limit?: number; conversationId?: string }) =>
      invoke("chat_history_search", {
        query: input.query,
        limit: input.limit ?? null,
        conversationId: input.conversationId ?? null,
      }),
    backfillEmbeddings: async () => ({ indexed: 0, skipped: 0, failed: 0 }),
  };

  const fsBridge = {
    getDataDir: () => rpc.fs.getDataDir(),
    readFile: async (filePath: string) => {
      const bytes = await invoke<number[]>("fs_read_file", { filePath });
      return new Uint8Array(bytes).buffer;
    },
    writeFile: (filePath: string, data: ArrayBuffer) =>
      invoke<string>("fs_write_file", { filePath, data: Array.from(new Uint8Array(data)) }),
    deleteFile: async (filePath: string) => {
      await rpc.fs.deleteFile({ file_path: filePath });
      return true;
    },
    fileExists: (filePath: string) => rpc.fs.fileExists({ file_path: filePath }),
    listFiles: (dir?: string) => rpc.fs.listFiles({ dir: dir ?? null }),
    listFilesRecursive: (dir: string) => rpc.fs.listFilesRecursive({ dir }),
    openDialog: (options?: unknown) =>
      invoke<{ canceled: boolean; filePaths: string[] }>("fs_open_dialog", {
        options: options ?? null,
      }),
    saveDialog: (options?: unknown) =>
      invoke<{ canceled: boolean; filePath?: string }>("fs_save_dialog", {
        options: options ?? null,
      }),
    getPathForFile: (_file: File) => "",
    onFileDrop: (cb: (paths: string[]) => void) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      void getCurrentWebview()
        .onDragDropEvent((event) => {
          if (event.payload.type === "drop" && event.payload.paths.length > 0) {
            cb(event.payload.paths);
          }
        })
        .then((fn) => {
          if (active) {
            unlisten = fn;
          } else {
            fn();
          }
        });
      return () => {
        active = false;
        unlisten?.();
      };
    },
  };
  win.desktopAPI = fsBridge;
  win.desktopFS = fsBridge;

  win.desktopDuckDB = {
    init: () => invoke("duckdb_init"),
    getStatus: () => invoke("duckdb_get_status"),
    listDatasets: () => invoke("duckdb_list_datasets"),
    registerCSVPathDataset: (input: unknown) => invoke("duckdb_register_csv_path", { input }),
    registerParquetPathDataset: (input: unknown) =>
      invoke("duckdb_register_parquet_path", { input }),
    previewDataset: (input: unknown) => invoke("duckdb_preview_dataset", { input }),
    summarizeDataset: (input: unknown) => invoke("duckdb_summarize_dataset", { input }),
    exportDataset: (input: unknown) => invoke("duckdb_export_dataset", { input }),
    deleteDataset: (input: { datasetId: string }) => invoke("duckdb_delete_dataset", { input }),
    getQueryMetrics: () => invoke("duckdb_get_query_metrics"),
    clearQueryMetrics: () => invoke("duckdb_clear_query_metrics"),
    runReadOnlyQuery: (sql: string) => invoke("duckdb_run_read_only_query", { sql }),
    runReadOnlyQueryArrow: async (sql: string) =>
      new Uint8Array(await invoke<ArrayBuffer>("duckdb_run_read_only_query_arrow", { sql })),
    profileDataset: (input: { datasetId: string }) =>
      invoke("duckdb_summarize_dataset", { input: { datasetId: input.datasetId } }),
    profileColumnDetail: (input: unknown) => invoke("duckdb_profile_column_detail", { input }),
    countRows: (input: unknown) => invoke("duckdb_count_rows", { input }),
    fetchKeysetPage: async (input: unknown) => {
      const res = await invoke<{
        arrow: number[];
        nextCursor: unknown;
        rowCount: number;
      }>("duckdb_fetch_keyset_page", { input });
      return {
        ...res,
        arrow: new Uint8Array(res.arrow),
      };
    },
    cancelQueries: (token: string) => invoke("duckdb_cancel_queries", { token }),
    resetCancelToken: (token: string) => invoke("duckdb_cancel_queries", { token }),
  };

  const MODEL_CATALOG: Record<string, { file: string; url: string; sha256?: string }> = {
    "minicpm-v-4.6-q4_k_m": {
      file: "minicpm-v-4.6-q4_k_m.gguf",
      url: "https://huggingface.co/openbmb/MiniCPM-V-4.6-gguf/resolve/main/MiniCPM-V-4_6-Q4_K_M.gguf?download=true",
      sha256: "6b0c74962c44bc6bf4b655b9b02c13eda9d5a0491543ae976d1ac18e4b7892e2",
    },
    "smolvlm2-2.2b-instruct-q4_k_m": {
      file: "smolvlm2-2.2b-instruct-q4_k_m.gguf",
      url: "https://huggingface.co/ggml-org/SmolVLM2-2.2B-Instruct-GGUF/resolve/main/SmolVLM2-2.2B-Instruct-Q4_K_M.gguf?download=true",
      sha256: "0cf76814555b8665149075b74ab6b5c1d428ea1d3d01c1918c12012e8d7c9f58",
    },
    "lfm2-5-2.6b-q4_k_m": {
      file: "lfm2-5-2.6b-q4_k_m.gguf",
      url: "https://huggingface.co/LiquidAI/LFM2.5-2.6B-GGUF/resolve/main/lfm2-5-2.6b-q4_k_m.gguf?download=true",
      sha256: "02a8b7e17487d326e46d68ce0ba24211e1b80a14c4cd0597fa73c1cd697f52ed",
    },
    "granite-4.0-1b-q4_k_m": {
      file: "granite-4.0-1b-q4_k_m.gguf",
      url: "https://huggingface.co/ibm-granite/granite-4.0-1b-GGUF/resolve/main/granite-4.0-1b-q4_k_m.gguf?download=true",
      sha256: "22ec0f9cc99a90185312de3c882c84e7bd6789bdd050389844380a01a831d7f1",
    },
    "qwen3.5-4b-instruct-ud-q4_k_xl": {
      file: "qwen3.5-4b-instruct-ud-q4_k_xl.gguf",
      url: "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/main/Qwen3.5-4B-UD-Q4_K_XL.gguf?download=true",
    },
    "qwen3-1.7b-q4_k_m": {
      file: "qwen3-1.7b-q4_k_m.gguf",
      url: "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-UD-Q4_K_XL.gguf?download=true",
      sha256: "01977643b1d7292d09eb6ef75c7af8b084a3bbf2cb4e1d128ab76adeb8d75490",
    },
    "granite-4.1-3b-instruct-q4_k_m": {
      file: "granite-4.1-3b-instruct-q4_k_m.gguf",
      url: "https://huggingface.co/ibm-granite/granite-4.1-3b-GGUF/resolve/main/granite-4.1-3b-Q4_K_M.gguf?download=true",
      sha256: "662b0626cd58f443baea23559b469df6576a81d349649c59413b36a9fb32eb29",
    },
    "all-minilm-l6-v2-embed-q8_0": {
      file: "all-minilm-l6-v2-embed-q8_0.gguf",
      url: "https://huggingface.co/second-state/All-MiniLM-L6-v2-Embedding-GGUF/resolve/main/all-MiniLM-L6-v2-Q8_0.gguf?download=true",
      sha256: "263215c3cadd6e16740741a7624ab4cbb6c8e777688bd5331ecfbf5681c2f8ed",
    },
  };

  win.desktopModels = {
    listPresence: () => rpc.models.listPresence(),
    isPresent: async (key: string) => {
      const entry = MODEL_CATALOG[key];
      const list = await rpc.models.listPresence();
      return list.some(
        (m) => m.present && (m.key === key || m.file === key || (entry && m.file === entry.file)),
      );
    },
    getHardwareProfile: () => invoke("models_hardware_profile"),
    recommendFit: (useCase?: string, limit?: number) =>
      invoke("models_recommend_fit", {
        useCase: useCase ?? null,
        limit: limit ?? null,
      }),
    download: (input: {
      key: string;
      url?: string;
      expectedSha256?: string;
      requestId: string;
    }) => {
      const entry = MODEL_CATALOG[input.key];
      const url = input.url ?? entry?.url;
      if (!url) {
        return Promise.reject(
          new Error(`Unknown model key "${input.key}": no download URL configured.`),
        );
      }
      return invoke("models_download", {
        key: entry?.file ?? input.key,
        url,
        expectedSha256: input.expectedSha256 ?? entry?.sha256 ?? null,
        requestId: input.requestId,
      });
    },
    onProgress: (
      requestId: string,
      cb: (progress: {
        percent: number;
        receivedBytes: number;
        totalBytes: number;
        done: boolean;
      }) => void,
    ) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      void listen<{
        key: string;
        requestId: string;
        receivedBytes: number;
        totalBytes: number;
      }>("models:download-progress", (e) => {
        if (e.payload.requestId !== requestId) return;
        const { receivedBytes, totalBytes } = e.payload;
        const percent =
          totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : 0;
        cb({
          percent,
          receivedBytes,
          totalBytes,
          done: totalBytes > 0 && receivedBytes >= totalBytes,
        });
      }).then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      });
      return () => {
        active = false;
        unlisten?.();
      };
    },
    abort: (requestId: string) => rpc.models.abort({ request_id: requestId }),
    delete: (key: string) => {
      const entry = MODEL_CATALOG[key];
      return rpc.models.delete({ key: entry?.file ?? key });
    },
  };

  win.desktopLlama = {
    listModels: () => invoke("llama_list_models"),
    isAvailable: () => invoke<boolean>("llama_is_available"),
    ensureModel: (input?: { file?: string }) =>
      invoke("llama_ensure_model", { input: input ?? null }),
    preloadWarmPrefix: async (_input: { systemPrefix: string }) => ({ warmed: false }),
    generate: (input: unknown) => invoke("llama_generate", { input }),
    generateStructured: (input: unknown) => invoke("llama_generate_structured", { input }),
    abort: (requestId: string) => invoke<boolean>("llama_abort", { requestId }),
    unload: () => invoke<void>("llama_unload"),
    onToken: (requestId: string, cb: (chunk: string) => void) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      void listen<{ requestId: string; chunk: string }>("llama:token", (e) => {
        if (e.payload.requestId === requestId) {
          cb(e.payload.chunk);
        }
      }).then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      });
      return () => {
        active = false;
        unlisten?.();
      };
    },
  };

  win.desktopEmbed = {
    ensureModel: (input?: { file?: string }) =>
      invoke("embed_ensure_model", { input: input ?? null }),
    embedOne: (input: { text: string; requestId?: string }) => invoke("embed_one", { input }),
    embedBatch: (input: { texts: string[]; requestId?: string }) =>
      invoke("embed_batch", { input }),
    abort: (requestId: string) => invoke<boolean>("llama_abort", { requestId }),
  };

  const chatListeners = new Set<Promise<void>>();
  const trackChatListener = (registration: Promise<void>) => {
    chatListeners.add(registration);
    void registration.then(
      () => chatListeners.delete(registration),
      () => chatListeners.delete(registration),
    );
  };
  win.desktopChatSession = {
    ready: async () => {
      await Promise.all(chatListeners);
    },
    open: (input: unknown) => invoke("chat_session_open", { input }),
    prompt: (input: unknown) => invoke("chat_session_prompt", { input }),
    abort: (requestId: string) => invoke<boolean>("llama_abort", { requestId }),
    preload: async (_input: { conversationId: string; text: string }) => {},
    history: (conversationId: string) => invoke("chat_session_history", { conversationId }),
    title: (conversationId: string) => invoke<string>("chat_session_title", { conversationId }),
    followUps: (conversationId: string) =>
      invoke<string[]>("chat_session_follow_ups", { conversationId }),
    dispose: (conversationId: string) =>
      invoke<boolean>("chat_session_dispose", { conversationId }),
    onToken: (requestId: string, cb: (chunk: string) => void) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      trackChatListener(
        listen<{ requestId: string; chunk: string }>("chat:token", (e) => {
          if (e.payload.requestId === requestId) {
            cb(e.payload.chunk);
          }
        }).then((fn) => {
          if (active) {
            unlisten = fn;
          } else {
            fn();
          }
        }),
      );
      return () => {
        active = false;
        unlisten?.();
      };
    },
    onReasoning: (requestId: string, cb: (chunk: string) => void) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      trackChatListener(
        listen<{ requestId: string; chunk: string }>("chat:reasoning", (e) => {
          if (active && e.payload.requestId === requestId) {
            cb(e.payload.chunk);
          }
        }).then((fn) => {
          if (active) {
            unlisten = fn;
          } else {
            fn();
          }
        }),
      );
      return () => {
        active = false;
        unlisten?.();
      };
    },
    onTool: (requestId: string, cb: (event: ChatToolEvent) => void) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      trackChatListener(
        listen<{ requestId: string; event: ChatToolEvent }>("chat:tool", (e) => {
          if (active && e.payload.requestId === requestId) {
            cb(e.payload.event);
          }
        }).then((fn) => {
          if (active) {
            unlisten = fn;
          } else {
            fn();
          }
        }),
      );
      return () => {
        active = false;
        unlisten?.();
      };
    },
  };

  type DiscoveredHub = {
    name: string;
    host: string;
    port: number;
    url: string;
    room: string;
    pairingRequired: boolean;
  };
  let lastDiscoveredHubs: DiscoveredHub[] = [];

  const discoverHubs = async (timeoutMs?: number): Promise<DiscoveredHub[]> => {
    try {
      const peers = await invoke<
        Array<{
          name: string;
          host: string;
          port: number;
          url?: string;
          room?: string;
          pairingRequired?: boolean;
        }>
      >("collab_discover_peers", { timeoutMs: timeoutMs ?? 1200 });
      const mapped = peers.map((p) => ({
        name: p.name,
        host: p.host,
        port: p.port,
        // mDNS records carry no scheme; the LAN hub's pairing handshake authenticates peers.
        // nosemgrep: javascript.lang.security.detect-insecure-websocket.detect-insecure-websocket
        url: p.url ?? `ws://${p.host}:${p.port}`,
        room: p.room ?? "default",
        pairingRequired: p.pairingRequired ?? true,
      }));
      lastDiscoveredHubs = mapped;
      return mapped;
    } catch {
      return [];
    }
  };

  win.desktopCollab = {
    start: (input?: unknown) => invoke("collab_start", { input: input ?? null }),
    stop: () => rpc.collab.stop(),
    status: () => rpc.collab.status(),
    getHostSecret: () => rpc.collab.getHostSecret(),
    guestPending: () => rpc.collab.guestPending(),
    guestResolve: (input: unknown) => invoke<unknown>("collab_guest_resolve", { input }),
    guestSessions: () => rpc.collab.guestSessions(),
    guestRevoke: (sub: string) => rpc.collab.guestRevoke({ sub }),
    discover: (timeoutMs?: number) => discoverHubs(timeoutMs),
    discoverPeers: (timeoutMs?: number) => discoverHubs(timeoutMs),
    getDiscovered: async () => lastDiscoveredHubs,
    fetchLanStatus: async (baseHttpUrl: string) => {
      const res = await fetch(`${baseHttpUrl.replace(/\/+$/, "")}/lan/status`);
      if (!res.ok) throw new Error(`LAN status HTTP ${res.status}`);
      return res.json();
    },
    getTlsStatus: () => rpc.collab.tlsStatus(),
    provisionTls: () => rpc.collab.provisionTls(),
    exportGuestTrust: async () => ({
      ok: true as const,
      path: await rpc.collab.exportGuestTrust(),
    }),
    onDiscovered: (cb: (event: { type: "up" | "down"; hub: DiscoveredHub }) => void) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      const seen = new Map<string, DiscoveredHub>();

      void listen<{ type: "up" | "down"; hub: DiscoveredHub }>("collab:discovered", (e) => {
        if (!active) return;
        cb(e.payload);
      }).then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      });

      const pollOnce = async (): Promise<void> => {
        if (!active) return;
        const hubs = await discoverHubs(900);
        if (!active) return;
        const nextKeys = new Set<string>();
        for (const hub of hubs) {
          const key = `${hub.host}:${hub.port}:${hub.room}`;
          nextKeys.add(key);
          if (!seen.has(key)) {
            seen.set(key, hub);
            cb({ type: "up", hub });
          }
        }
        for (const [key, prev] of seen) {
          if (!nextKeys.has(key)) {
            seen.delete(key);
            cb({ type: "down", hub: prev });
          }
        }
      };

      void pollOnce();
      const timer = setInterval(() => {
        void pollOnce();
      }, 10_000);

      return () => {
        active = false;
        clearInterval(timer);
        unlisten?.();
      };
    },
  };

  win.desktopAnalyticsSnapshots = {
    save: (input: unknown) => invoke("analytics_snapshots_save", { input }),
    list: (tableName?: string, limit?: number, offset?: number) =>
      invoke("analytics_snapshots_list", {
        tableName: tableName ?? null,
        limit: limit ?? null,
        offset: offset ?? null,
      }),
    get: async (id: number) => {
      const row = await invoke<unknown | null>("analytics_snapshots_get", { id });
      return row ?? undefined;
    },
    delete: (id: number) => invoke<void>("analytics_snapshots_delete", { id }),
  };

  win.desktopPyodide = {
    status: () => rpc.pyodide.status(),
    download: () => invoke("pyodide_download"),
    cancel: () => rpc.pyodide.cancel(),
    version: () => rpc.pyodide.version(),
    onProgress: (cb: (progress: { file: string; received: number; total: number }) => void) => {
      let unlisten: (() => void) | null = null;
      let active = true;
      void listen<{ file: string; received: number; total: number }>("pyodide:progress", (e) => {
        cb(e.payload);
      }).then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      });
      return () => {
        active = false;
        unlisten?.();
      };
    },
  };

  win.tauriTelecomSpec = {
    load: () => rpc.telecomSpec.load(),
    preview: (rawYaml: string) => invoke("telecom_spec_preview", { rawYaml }),
    save: (rawYaml: string, expectedYaml: string | null) =>
      rpc.telecomSpec.save({ raw_yaml: rawYaml, expected_yaml: expectedYaml }),
    reset: (expectedYaml: string | null) => rpc.telecomSpec.reset({ expected_yaml: expectedYaml }),
  };

  win.tauriOffice = {
    listExcelSheets: (filePath: string) => invoke<string[]>("excel_list_sheets", { filePath }),
    exportDatasetToExcel: (datasetId: string, targetPath: string) =>
      invoke("excel_export_dataset", { datasetId, targetPath }),
    exportTypstPdf: (input: {
      title: string;
      subtitle?: string;
      sections: Array<{ heading: string; body: string }>;
      targetPath: string;
    }) => invoke("pdf_export_typst_report", { input }),
    renderSvgToPng: async (svg: string, scale?: number) =>
      new Uint8Array(await invoke<ArrayBuffer>("svg_render_to_png", { svg, scale: scale ?? null })),
  };

  win.tauriRag = {
    indexDocument: (input: { docId: string; title: string; kind: string; body: string }) =>
      invoke<void>("rag_index_document", { input }),
    deleteDocument: (docId: string) => rpc.rag.deleteDocument({ doc_id: docId }),
    search: (query: string, limit?: number) => rpc.rag.search({ query, limit: limit ?? null }),
  };

  win.tauriSandbox = {
    status: () => rpc.sandbox.status(),
    runPython: (input: {
      source: string;
      datasetId?: string;
      image?: string;
      timeoutMs?: number;
    }) => invoke("sandbox_run_python", { input }),
    runRalphLoop: (input: { goal: string; datasetId: string; maxIterations?: number }) =>
      invoke("chat_session_run_ralph_loop", { input }),
  };

  win.tauriDuckdbVersions = {
    snapshot: (datasetId: string) => invoke("duckdb_snapshot_dataset_version", { datasetId }),
    list: (datasetId: string) => invoke("duckdb_list_dataset_versions", { datasetId }),
  };
}
