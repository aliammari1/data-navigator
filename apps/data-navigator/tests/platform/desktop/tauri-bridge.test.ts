/**
 * Contract tests for src/adapters/desktop/tauri-bridge.ts.
 *
 * The bridge installs `window.desktop*` / `window.tauri*` wrappers over Tauri
 * IPC. Every wrapper is a mapping (bridge method -> Rust command name +
 * argument shape, or -> oRPC procedure). These tests pin those mappings with
 * mocked Tauri APIs, plus the invoke() error normalization and the event
 * listener adapters (auth, models, llama, chat, collab, file-drop).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installTauriDesktopBridge, isTauriRuntime } from "@/adapters/desktop/tauri-bridge";

type ListenHandler = (event: { payload: never }) => void;
type DragDropHandler = (event: { payload: unknown }) => void;

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  listen: vi.fn(),
  onDragDropEvent: vi.fn(),
  getRpcClient: vi.fn(),
  rpc: {
    runtime: { getMode: vi.fn(), setMode: vi.fn() },
    auth: {
      hasOwner: vi.fn(),
      getOwnerInfo: vi.fn(),
      isLocked: vi.fn(),
      lock: vi.fn(),
      logout: vi.fn(),
      dbStatus: vi.fn(),
    },
    settings: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), export: vi.fn() },
    analytics: { getAuditLogs: vi.fn() },
    collab: {
      status: vi.fn(),
      stop: vi.fn(),
      getHostSecret: vi.fn(),
      tlsStatus: vi.fn(),
      provisionTls: vi.fn(),
      exportGuestTrust: vi.fn(),
      guestPending: vi.fn(),
      guestSessions: vi.fn(),
      guestRevoke: vi.fn(),
    },
    telecomSpec: { load: vi.fn(), save: vi.fn(), reset: vi.fn() },
    sandbox: { status: vi.fn() },
    pyodide: { status: vi.fn(), version: vi.fn(), cancel: vi.fn() },
    fs: {
      getDataDir: vi.fn(),
      fileExists: vi.fn(),
      deleteFile: vi.fn(),
      listFiles: vi.fn(),
      listFilesRecursive: vi.fn(),
    },
    rag: { search: vi.fn(), deleteDocument: vi.fn() },
    models: { listPresence: vi.fn(), abort: vi.fn(), delete: vi.fn() },
  },
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: mocks.listen }));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: mocks.onDragDropEvent }),
}));
vi.mock("@/adapters/desktop/orpc-client", () => ({
  getTauriRpcClient: mocks.getRpcClient,
}));

interface ExtraBridges {
  desktopRuntime: {
    getMode: () => Promise<unknown>;
    setMode: (mode: "offline" | "online") => Promise<unknown>;
  };
  tauriOffice: {
    listExcelSheets: (filePath: string) => Promise<unknown>;
    exportDatasetToExcel: (datasetId: string, targetPath: string) => Promise<unknown>;
    exportTypstPdf: (input: unknown) => Promise<unknown>;
    renderSvgToPng: (svg: string, scale?: number) => Promise<Uint8Array>;
  };
  tauriRag: {
    indexDocument: (input: unknown) => Promise<unknown>;
    deleteDocument: (docId: string) => Promise<unknown>;
    search: (query: string, limit?: number) => Promise<unknown>;
  };
  tauriSandbox: {
    status: () => Promise<unknown>;
    runPython: (input: unknown) => Promise<unknown>;
    runRalphLoop: (input: unknown) => Promise<unknown>;
  };
  tauriDuckdbVersions: {
    snapshot: (datasetId: string) => Promise<unknown>;
    list: (datasetId: string) => Promise<unknown>;
  };
}

function extraBridges(): ExtraBridges {
  return window as unknown as ExtraBridges;
}

let listenHandlers: Map<string, Set<ListenHandler>>;
let dragDropHandlers: Set<DragDropHandler>;
let discoveredPeers: Array<Record<string, unknown>>;

function invokeCalls(): unknown[] {
  return mocks.invoke.mock.calls.map(([cmd, args]) => (args === undefined ? [cmd] : [cmd, args]));
}

function emitListen(event: string, payload: unknown) {
  for (const handler of [...(listenHandlers.get(event) ?? [])]) {
    handler({ payload: payload as never });
  }
}

function emitDragDrop(payload: unknown) {
  for (const handler of [...dragDropHandlers]) {
    handler({ payload });
  }
}

beforeEach(() => {
  listenHandlers = new Map();
  dragDropHandlers = new Set();
  discoveredPeers = [{ name: "hub-1", host: "127.0.0.1", port: 9000 }];

  mocks.getRpcClient.mockReturnValue(mocks.rpc);
  mocks.listen.mockImplementation((name: string, handler: ListenHandler) => {
    const handlers = listenHandlers.get(name) ?? new Set<ListenHandler>();
    listenHandlers.set(name, handlers);
    handlers.add(handler);
    return Promise.resolve(
      vi.fn(() => {
        handlers.delete(handler);
      }),
    );
  });
  mocks.onDragDropEvent.mockImplementation((handler: DragDropHandler) => {
    dragDropHandlers.add(handler);
    return Promise.resolve(
      vi.fn(() => {
        dragDropHandlers.delete(handler);
      }),
    );
  });
  mocks.invoke.mockImplementation(async (cmd: string) => {
    switch (cmd) {
      case "fs_read_file":
        return [1, 2, 3];
      case "duckdb_run_read_only_query_arrow":
      case "svg_render_to_png":
        return new ArrayBuffer(3);
      case "duckdb_fetch_keyset_page":
        return { arrow: [4, 5], nextCursor: "c2", rowCount: 2 };
      case "collab_discover_peers":
        return discoveredPeers;
      case "llama_is_available":
        return true;
      default:
        return undefined;
    }
  });
  for (const group of Object.values(mocks.rpc)) {
    for (const fn of Object.values(group)) {
      fn.mockResolvedValue(undefined);
    }
  }
  mocks.rpc.models.listPresence.mockResolvedValue([
    { key: "minicpm", file: "minicpm-v-4.6-q4_k_m.gguf", present: true },
    { key: "absent", file: "absent.gguf", present: false },
  ]);
  mocks.rpc.collab.exportGuestTrust.mockResolvedValue("/data/guest-trust.json");

  (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__ = {};
  installTauriDesktopBridge();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
  delete (window as Window & { __DN_TAURI_BRIDGE_INSTALLED__?: boolean })
    .__DN_TAURI_BRIDGE_INSTALLED__;
});

describe("installTauriDesktopBridge gating", () => {
  it("reports the runtime and installs idempotently", () => {
    expect(isTauriRuntime()).toBe(true);
    installTauriDesktopBridge();
    expect(mocks.getRpcClient).toHaveBeenCalledOnce();
  });

  it("is a no-op outside the Tauri runtime", () => {
    delete (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
    delete (window as Window & { __DN_TAURI_BRIDGE_INSTALLED__?: boolean })
      .__DN_TAURI_BRIDGE_INSTALLED__;
    (window as Window & { desktopRuntime?: unknown }).desktopRuntime = undefined;
    installTauriDesktopBridge();
    expect(isTauriRuntime()).toBe(false);
    expect((window as Window & { desktopRuntime?: unknown }).desktopRuntime).toBeUndefined();
  });

  it("normalizes invoke() rejections into Error instances", async () => {
    const original = new Error("native failure");
    mocks.invoke.mockRejectedValueOnce("plain string failure");
    await expect(window.desktopAuth.vaultRetry?.()).rejects.toEqual(
      new Error("plain string failure"),
    );
    mocks.invoke.mockRejectedValueOnce(original);
    await expect(window.desktopAuth.vaultRetry?.()).rejects.toBe(original);
    mocks.invoke.mockRejectedValueOnce(42);
    await expect(window.desktopAuth.vaultRetry?.()).rejects.toEqual(new Error("42"));
  });
});

describe("runtime, auth, settings and analytics bridges", () => {
  it("routes runtime/settings/analytics calls to the oRPC client and auth fallbacks to invoke", async () => {
    const { desktopRuntime } = extraBridges();
    await desktopRuntime.getMode();
    await desktopRuntime.setMode("online");
    await window.desktopAuth.hasOwner();
    await window.desktopAuth.getOwnerInfo();
    await window.desktopAuth.dbStatus?.();
    await window.desktopAuth.vaultRetry?.();
    await window.desktopAuth.recoverKey?.("recovery-key");
    await window.desktopAuth.isLocked();
    await window.desktopAuth.lock();
    await window.desktopAuth.signUp({ name: "Owner", email: "o@example.test", password: "pw" });
    await window.desktopAuth.login({ email: "o@example.test", password: "pw" });
    await window.desktopAuth.getSession();
    await window.desktopAuth.logout();
    await window.desktopAuth.changePassword({
      currentPassword: "old",
      newPassword: "new-secret",
    });
    await window.desktopSettings.get("ui", "theme");
    await window.desktopSettings.set("ui", "theme", "dark");
    await window.desktopSettings.delete("ui", "theme");
    await window.desktopSettings.export();
    await window.desktopSettings.export("ui");
    await window.desktopAnalytics.recordAudit({ action: "login" });
    await window.desktopAnalytics.getAuditLogs();

    expect(mocks.rpc.runtime.getMode).toHaveBeenCalledOnce();
    expect(mocks.rpc.runtime.setMode).toHaveBeenCalledExactlyOnceWith({ mode: "online" });
    expect(mocks.rpc.auth.hasOwner).toHaveBeenCalledOnce();
    expect(mocks.rpc.auth.lock).toHaveBeenCalledOnce();
    expect(mocks.rpc.auth.logout).toHaveBeenCalledOnce();
    expect(mocks.rpc.settings.export.mock.calls).toEqual([
      [{ namespace: null }],
      [{ namespace: "ui" }],
    ]);
    expect(mocks.rpc.analytics.getAuditLogs).toHaveBeenCalledExactlyOnceWith({ limit: null });
    expect(invokeCalls()).toEqual([
      ["vault_retry"],
      ["auth_recover_key", { key: "recovery-key" }],
      ["auth_sign_up", { input: { name: "Owner", email: "o@example.test", password: "pw" } }],
      ["auth_login", { input: { email: "o@example.test", password: "pw" } }],
      ["auth_get_session"],
      ["auth_change_password", { input: { currentPassword: "old", newPassword: "new-secret" } }],
      ["analytics_record_audit", { input: { action: "login" } }],
    ]);
  });

  it("delivers auth events and stops listening on unsubscribe", async () => {
    const onLockChanged = vi.fn();
    const onExpired = vi.fn();
    const onExpiringSoon = vi.fn();
    const stopLock = window.desktopAuth.onLockChanged(onLockChanged);
    const stopExpired = window.desktopAuth.onSessionExpired(onExpired);
    const stopSoon = window.desktopAuth.onSessionExpiringSoon?.(onExpiringSoon);
    await Promise.resolve();

    emitListen("auth:lock-changed", 1);
    emitListen("auth:session-expired", undefined);
    emitListen("auth:session-expiring-soon", { minutesRemaining: 5 });
    stopLock();
    stopExpired();
    stopSoon?.();

    emitListen("auth:lock-changed", false);
    emitListen("auth:session-expired", undefined);
    emitListen("auth:session-expiring-soon", { minutesRemaining: 1 });

    expect([onLockChanged.mock.calls, onExpired.mock.calls, onExpiringSoon.mock.calls]).toEqual([
      [[true]],
      [[]],
      [[{ minutesRemaining: 5 }]],
    ]);
  });
});

describe("chat history bridge", () => {
  it("maps every history call to its command with null-filled defaults", async () => {
    const bridge = window.desktopChatHistory;
    await bridge.create();
    await bridge.create({ id: "c1", title: "Notes", datasetId: "ds1", model: "m1" });
    await bridge.list();
    await bridge.list({ limit: 5, search: "rev" });
    await bridge.rename("c1", "Renamed");
    await bridge.pin("c1", true);
    await bridge.setModel("c1", null);
    await bridge.delete("c1");
    await bridge.delete({ id: "c2" });
    await bridge.appendMessage({ conversationId: "c1", role: "user", content: "hi" });
    await bridge.messages("c1");
    await bridge.messages({ conversationId: "c2" });
    await bridge.searchMessages({ query: "revenue" });
    await expect(bridge.backfillEmbeddings()).resolves.toEqual({
      indexed: 0,
      skipped: 0,
      failed: 0,
    });

    expect(invokeCalls()).toEqual([
      ["chat_history_create", { id: null, title: null, datasetId: null, model: null }],
      ["chat_history_create", { id: "c1", title: "Notes", datasetId: "ds1", model: "m1" }],
      ["chat_history_list", { limit: null, search: null }],
      ["chat_history_list", { limit: 5, search: "rev" }],
      ["chat_history_rename", { id: "c1", title: "Renamed" }],
      ["chat_history_pin", { id: "c1", pinned: true }],
      ["chat_history_set_model", { id: "c1", model: null }],
      ["chat_history_delete", { id: "c1" }],
      ["chat_history_delete", { id: "c2" }],
      ["chat_history_append_message", { conversationId: "c1", role: "user", content: "hi" }],
      ["chat_history_messages", { conversationId: "c1" }],
      ["chat_history_messages", { conversationId: "c2" }],
      ["chat_history_search", { query: "revenue", limit: null, conversationId: null }],
    ]);
  });
});

describe("filesystem bridge", () => {
  it("converts byte arrays, delegates dialogs and reports drops", async () => {
    const bridge = window.desktopFS;
    await bridge.getDataDir();
    await expect(bridge.readFile("/data/a.csv")).resolves.toEqual(new Uint8Array([1, 2, 3]).buffer);
    await bridge.writeFile("/data/a.csv", new Uint8Array([9, 8]).buffer);
    await expect(bridge.deleteFile("/data/a.csv")).resolves.toBe(true);
    await bridge.fileExists("/data/a.csv");
    await bridge.listFiles();
    await bridge.listFilesRecursive("/data");
    await bridge.openDialog();
    await bridge.saveDialog({ defaultPath: "/out.csv" });
    expect(bridge.getPathForFile(new File([], "a.csv"))).toBe("");

    const onDrop = vi.fn();
    const stop = bridge.onFileDrop(onDrop);
    await Promise.resolve();
    emitDragDrop({ type: "drop", paths: ["/data/a.csv"] });
    emitDragDrop({ type: "drop", paths: [] });
    emitDragDrop({ type: "over", paths: ["/data/b.csv"] });
    stop();
    emitDragDrop({ type: "drop", paths: ["/data/late.csv"] });

    expect(mocks.rpc.fs.deleteFile).toHaveBeenCalledExactlyOnceWith({ file_path: "/data/a.csv" });
    expect(mocks.rpc.fs.fileExists).toHaveBeenCalledExactlyOnceWith({ file_path: "/data/a.csv" });
    expect(mocks.rpc.fs.listFiles).toHaveBeenCalledExactlyOnceWith({ dir: null });
    expect(mocks.rpc.fs.listFilesRecursive).toHaveBeenCalledExactlyOnceWith({ dir: "/data" });
    expect(invokeCalls()).toEqual([
      ["fs_read_file", { filePath: "/data/a.csv" }],
      ["fs_write_file", { filePath: "/data/a.csv", data: [9, 8] }],
      ["fs_open_dialog", { options: null }],
      ["fs_save_dialog", { options: { defaultPath: "/out.csv" } }],
    ]);
    expect(onDrop.mock.calls).toEqual([[["/data/a.csv"]]]);
  });
});

describe("DuckDB bridge", () => {
  it("maps dataset, query and keyset calls and converts Arrow bytes", async () => {
    const bridge = window.desktopDuckDB;
    await bridge.init();
    await bridge.getStatus();
    await bridge.listDatasets();
    await bridge.registerCSVPathDataset({ path: "/a.csv" });
    await bridge.registerParquetPathDataset({ path: "/a.parquet" });
    await bridge.previewDataset({ datasetId: "ds1" });
    await bridge.summarizeDataset({ datasetId: "ds1" });
    await bridge.exportDataset({ datasetId: "ds1" });
    await bridge.deleteDataset({ datasetId: "ds1" });
    await bridge.getQueryMetrics();
    await bridge.clearQueryMetrics();
    await bridge.runReadOnlyQuery("SELECT 1");
    await expect(bridge.runReadOnlyQueryArrow("SELECT 1")).resolves.toEqual(new Uint8Array(3));
    await bridge.profileDataset({ datasetId: "ds1" });
    await bridge.profileColumnDetail({ datasetId: "ds1" });
    await bridge.countRows({ datasetId: "ds1" });
    await expect(bridge.fetchKeysetPage({ datasetId: "ds1" })).resolves.toEqual({
      arrow: new Uint8Array([4, 5]),
      nextCursor: "c2",
      rowCount: 2,
    });
    await bridge.cancelQueries("tok-1");
    await bridge.resetCancelToken("tok-2");

    expect(invokeCalls()).toEqual([
      ["duckdb_init"],
      ["duckdb_get_status"],
      ["duckdb_list_datasets"],
      ["duckdb_register_csv_path", { input: { path: "/a.csv" } }],
      ["duckdb_register_parquet_path", { input: { path: "/a.parquet" } }],
      ["duckdb_preview_dataset", { input: { datasetId: "ds1" } }],
      ["duckdb_summarize_dataset", { input: { datasetId: "ds1" } }],
      ["duckdb_export_dataset", { input: { datasetId: "ds1" } }],
      ["duckdb_delete_dataset", { input: { datasetId: "ds1" } }],
      ["duckdb_get_query_metrics"],
      ["duckdb_clear_query_metrics"],
      ["duckdb_run_read_only_query", { sql: "SELECT 1" }],
      ["duckdb_run_read_only_query_arrow", { sql: "SELECT 1" }],
      ["duckdb_summarize_dataset", { input: { datasetId: "ds1" } }],
      ["duckdb_profile_column_detail", { input: { datasetId: "ds1" } }],
      ["duckdb_count_rows", { input: { datasetId: "ds1" } }],
      ["duckdb_fetch_keyset_page", { input: { datasetId: "ds1" } }],
      ["duckdb_cancel_queries", { token: "tok-1" }],
      ["duckdb_cancel_queries", { token: "tok-2" }],
    ]);
  });
});

describe("models, llama, embed and chat-session bridges", () => {
  it("resolves model presence by key, file and catalog entry", async () => {
    await expect(window.desktopModels.listPresence()).resolves.toEqual([
      { key: "minicpm", file: "minicpm-v-4.6-q4_k_m.gguf", present: true },
      { key: "absent", file: "absent.gguf", present: false },
    ]);
    await expect(window.desktopModels.isPresent("minicpm-v-4.6-q4_k_m")).resolves.toBe(true);
    await expect(window.desktopModels.isPresent("minicpm-v-4.6-q4_k_m.gguf")).resolves.toBe(true);
    await expect(window.desktopModels.isPresent("minicpm")).resolves.toBe(true);
    await expect(window.desktopModels.isPresent("absent")).resolves.toBe(false);
    await window.desktopModels.getHardwareProfile();
    await window.desktopModels.recommendFit();
    await window.desktopModels.recommendFit("chat", 3);
    await window.desktopModels.download({ key: "qwen3-1.7b-q4_k_m", requestId: "r1" });
    await window.desktopModels.download({
      key: "custom",
      url: "https://example.test/m.gguf",
      expectedSha256: "abc",
      requestId: "r2",
    });
    await expect(
      window.desktopModels.download({ key: "unknown-key", requestId: "r3" }),
    ).rejects.toThrow('Unknown model key "unknown-key"');
    await window.desktopModels.abort("r1");
    await window.desktopModels.delete("qwen3-1.7b-q4_k_m");
    await window.desktopModels.delete("custom.gguf");

    expect(mocks.rpc.models.delete.mock.calls).toEqual([
      [{ key: "qwen3-1.7b-q4_k_m.gguf" }],
      [{ key: "custom.gguf" }],
    ]);
    expect(invokeCalls()).toEqual([
      ["models_hardware_profile"],
      ["models_recommend_fit", { useCase: null, limit: null }],
      ["models_recommend_fit", { useCase: "chat", limit: 3 }],
      [
        "models_download",
        {
          key: "qwen3-1.7b-q4_k_m.gguf",
          url: "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-UD-Q4_K_XL.gguf?download=true",
          expectedSha256: "01977643b1d7292d09eb6ef75c7af8b084a3bbf2cb4e1d128ab76adeb8d75490",
          requestId: "r1",
        },
      ],
      [
        "models_download",
        {
          key: "custom",
          url: "https://example.test/m.gguf",
          expectedSha256: "abc",
          requestId: "r2",
        },
      ],
    ]);
  });

  it("reports download progress only for the matching request", async () => {
    const onProgress = vi.fn();
    const stop = window.desktopModels.onProgress("r1", onProgress);
    await Promise.resolve();
    emitListen("models:download-progress", {
      requestId: "other",
      receivedBytes: 5,
      totalBytes: 10,
    });
    emitListen("models:download-progress", { requestId: "r1", receivedBytes: 5, totalBytes: 10 });
    emitListen("models:download-progress", { requestId: "r1", receivedBytes: 0, totalBytes: 0 });
    stop();
    emitListen("models:download-progress", { requestId: "r1", receivedBytes: 10, totalBytes: 10 });
    expect(onProgress.mock.calls).toEqual([
      [{ percent: 50, receivedBytes: 5, totalBytes: 10, done: false }],
      [{ percent: 0, receivedBytes: 0, totalBytes: 0, done: false }],
    ]);
  });

  it("maps llama, embed and chat-session calls and token streaming", async () => {
    const llama = window.desktopLlama as typeof window.desktopLlama & {
      unload: () => Promise<void>;
    };
    await llama.listModels();
    await expect(llama.isAvailable()).resolves.toBe(true);
    await llama.ensureModel();
    await expect(llama.preloadWarmPrefix({ systemPrefix: "sys" })).resolves.toEqual({
      warmed: false,
    });
    await llama.generate({ prompt: "hi" });
    await llama.generateStructured({ prompt: "hi" });
    await llama.abort("req-1");
    await llama.unload();
    const onToken = vi.fn();
    const stopToken = llama.onToken("req-1", onToken);
    await Promise.resolve();
    emitListen("llama:token", { requestId: "other", chunk: "no" });
    emitListen("llama:token", { requestId: "req-1", chunk: "yes" });
    stopToken();
    emitListen("llama:token", { requestId: "req-1", chunk: "late" });

    await window.desktopEmbed.ensureModel({ file: "e.gguf" });
    await window.desktopEmbed.embedOne({ text: "hello" });
    await window.desktopEmbed.embedBatch({ texts: ["a", "b"] });
    await window.desktopEmbed.abort("emb-1");

    const chat = window.desktopChatSession;
    await chat.ready();
    await chat.open({ conversationId: "c1" });
    await chat.prompt({ text: "hi" });
    await chat.abort("c-req");
    await chat.preload({ conversationId: "c1", text: "prefix" });
    await chat.history("c1");
    await chat.title("c1");
    await chat.followUps("c1");
    await chat.dispose("c1");
    const onChatToken = vi.fn();
    const onReasoning = vi.fn();
    const onTool = vi.fn();
    const stopChat = chat.onToken("req-9", onChatToken);
    const stopReasoning = chat.onReasoning("req-9", onReasoning);
    const stopTool = chat.onTool("req-9", onTool);
    await Promise.resolve();
    emitListen("chat:token", { requestId: "req-9", chunk: "tok" });
    emitListen("chat:reasoning", { requestId: "req-9", chunk: "why" });
    emitListen("chat:tool", { requestId: "other", event: { name: "no" } });
    emitListen("chat:tool", { requestId: "req-9", event: { name: "get_schema" } });
    stopChat();
    stopReasoning();
    stopTool();
    emitListen("chat:token", { requestId: "req-9", chunk: "late" });
    emitListen("chat:reasoning", { requestId: "req-9", chunk: "late" });
    emitListen("chat:tool", { requestId: "req-9", event: { name: "late" } });

    expect(onToken.mock.calls).toEqual([["yes"]]);
    expect([onChatToken.mock.calls, onReasoning.mock.calls, onTool.mock.calls]).toEqual([
      [["tok"]],
      [["why"]],
      [[{ name: "get_schema" }]],
    ]);
    expect(invokeCalls()).toEqual([
      ["llama_list_models"],
      ["llama_is_available"],
      ["llama_ensure_model", { input: null }],
      ["llama_generate", { input: { prompt: "hi" } }],
      ["llama_generate_structured", { input: { prompt: "hi" } }],
      ["llama_abort", { requestId: "req-1" }],
      ["llama_unload"],
      ["embed_ensure_model", { input: { file: "e.gguf" } }],
      ["embed_one", { input: { text: "hello" } }],
      ["embed_batch", { input: { texts: ["a", "b"] } }],
      ["llama_abort", { requestId: "emb-1" }],
      ["chat_session_open", { input: { conversationId: "c1" } }],
      ["chat_session_prompt", { input: { text: "hi" } }],
      ["llama_abort", { requestId: "c-req" }],
      ["chat_session_history", { conversationId: "c1" }],
      ["chat_session_title", { conversationId: "c1" }],
      ["chat_session_follow_ups", { conversationId: "c1" }],
      ["chat_session_dispose", { conversationId: "c1" }],
    ]);
  });
});

describe("collaboration bridge", () => {
  it("maps collab calls, discovers hubs with defaults and fetches LAN status", async () => {
    const bridge = window.desktopCollab;
    await bridge.start();
    await bridge.stop();
    await bridge.status();
    await bridge.getHostSecret();
    await bridge.guestPending();
    await bridge.guestResolve({ sub: "guest-1" });
    await bridge.guestSessions();
    await bridge.guestRevoke("guest-1");
    await expect(bridge.discover()).resolves.toEqual([
      {
        name: "hub-1",
        host: "127.0.0.1",
        port: 9000,
        url: "ws://127.0.0.1:9000",
        room: "default",
        pairingRequired: true,
      },
    ]);
    await expect(bridge.getDiscovered()).resolves.toEqual([
      {
        name: "hub-1",
        host: "127.0.0.1",
        port: 9000,
        url: "ws://127.0.0.1:9000",
        room: "default",
        pairingRequired: true,
      },
    ]);
    await bridge.getTlsStatus();
    await bridge.provisionTls();
    await expect(bridge.exportGuestTrust()).resolves.toEqual({
      ok: true,
      path: "/data/guest-trust.json",
    });

    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ up: true }) });
    vi.stubGlobal("fetch", fetchMock);
    await expect(bridge.fetchLanStatus("http://127.0.0.1:9000/")).resolves.toEqual({ up: true });
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503 });
    await expect(bridge.fetchLanStatus("http://127.0.0.1:9000")).rejects.toEqual(
      new Error("LAN status HTTP 503"),
    );

    expect(fetchMock.mock.calls).toEqual([
      ["http://127.0.0.1:9000/lan/status"],
      ["http://127.0.0.1:9000/lan/status"],
    ]);
    expect(mocks.rpc.collab.guestRevoke).toHaveBeenCalledExactlyOnceWith({ sub: "guest-1" });
    expect(invokeCalls()).toEqual([
      ["collab_start", { input: null }],
      ["collab_guest_resolve", { input: { sub: "guest-1" } }],
      ["collab_discover_peers", { timeoutMs: 1200 }],
    ]);
  });

  it("polls for hubs, emits up/down transitions and stops polling on unsubscribe", async () => {
    vi.useFakeTimers();
    const onDiscovered = vi.fn();
    const stop = window.desktopCollab.onDiscovered(onDiscovered);
    await vi.advanceTimersByTimeAsync(0);

    discoveredPeers = [];
    await vi.advanceTimersByTimeAsync(10_000);
    stop();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(onDiscovered.mock.calls).toEqual([
      [
        {
          type: "up",
          hub: {
            name: "hub-1",
            host: "127.0.0.1",
            port: 9000,
            url: "ws://127.0.0.1:9000",
            room: "default",
            pairingRequired: true,
          },
        },
      ],
      [
        {
          type: "down",
          hub: {
            name: "hub-1",
            host: "127.0.0.1",
            port: 9000,
            url: "ws://127.0.0.1:9000",
            room: "default",
            pairingRequired: true,
          },
        },
      ],
    ]);
  });

  it("returns an empty hub list when discovery fails", async () => {
    mocks.invoke.mockRejectedValueOnce(new Error("mdns unavailable"));
    await expect(window.desktopCollab.discoverPeers(500)).resolves.toEqual([]);
    expect(invokeCalls()).toEqual([["collab_discover_peers", { timeoutMs: 500 }]]);
  });
});

describe("remaining bridges", () => {
  it("maps analytics snapshots, pyodide, telecom spec, office, rag, sandbox and versions", async () => {
    const snapshots = window.desktopAnalyticsSnapshots;
    await snapshots.save({ table: "t" });
    await snapshots.list();
    await snapshots.list("t", 10, 5);
    mocks.invoke.mockResolvedValueOnce(null);
    await expect(snapshots.get(7)).resolves.toBeUndefined();
    await snapshots.delete(7);

    const pyodide = window.desktopPyodide;
    await pyodide.status();
    await pyodide.download();
    await pyodide.cancel();
    await pyodide.version();
    const onPyodideProgress = vi.fn();
    const stopPyodide = pyodide.onProgress(onPyodideProgress);
    await Promise.resolve();
    emitListen("pyodide:progress", { file: "core.zip", received: 5, total: 10 });
    stopPyodide();
    emitListen("pyodide:progress", { file: "late.zip", received: 10, total: 10 });

    const { tauriTelecomSpec } = window as unknown as {
      tauriTelecomSpec: ExtraBridges["tauriSandbox"] & {
        load: () => Promise<unknown>;
        preview: (rawYaml: string) => Promise<unknown>;
        save: (rawYaml: string, expectedYaml: string | null) => Promise<unknown>;
        reset: (expectedYaml: string | null) => Promise<unknown>;
      };
    };
    await tauriTelecomSpec.load();
    await tauriTelecomSpec.preview("channels: []");
    await tauriTelecomSpec.save("a: 1", "a: 0");
    await tauriTelecomSpec.reset(null);

    const extra = extraBridges();
    await extra.tauriOffice.listExcelSheets("/book.xlsx");
    await extra.tauriOffice.exportDatasetToExcel("ds1", "/out.xlsx");
    await extra.tauriOffice.exportTypstPdf({ title: "Report" });
    await expect(extra.tauriOffice.renderSvgToPng("<svg/>", 2)).resolves.toEqual(new Uint8Array(3));
    await extra.tauriRag.indexDocument({ docId: "d1", title: "T", kind: "md", body: "text" });
    await extra.tauriRag.deleteDocument("d1");
    await extra.tauriRag.search("revenue");
    await extra.tauriSandbox.status();
    await extra.tauriSandbox.runPython({ source: "print(1)" });
    await extra.tauriSandbox.runRalphLoop({ goal: "g", datasetId: "ds1" });
    await extra.tauriDuckdbVersions.snapshot("ds1");
    await extra.tauriDuckdbVersions.list("ds1");

    expect(onPyodideProgress.mock.calls).toEqual([[{ file: "core.zip", received: 5, total: 10 }]]);
    expect(mocks.rpc.telecomSpec.save).toHaveBeenCalledExactlyOnceWith({
      raw_yaml: "a: 1",
      expected_yaml: "a: 0",
    });
    expect(mocks.rpc.rag.search).toHaveBeenCalledExactlyOnceWith({ query: "revenue", limit: null });
    expect(invokeCalls()).toEqual([
      ["analytics_snapshots_save", { input: { table: "t" } }],
      ["analytics_snapshots_list", { tableName: null, limit: null, offset: null }],
      ["analytics_snapshots_list", { tableName: "t", limit: 10, offset: 5 }],
      ["analytics_snapshots_get", { id: 7 }],
      ["analytics_snapshots_delete", { id: 7 }],
      ["pyodide_download"],
      ["telecom_spec_preview", { rawYaml: "channels: []" }],
      ["excel_list_sheets", { filePath: "/book.xlsx" }],
      ["excel_export_dataset", { datasetId: "ds1", targetPath: "/out.xlsx" }],
      ["pdf_export_typst_report", { input: { title: "Report" } }],
      ["svg_render_to_png", { svg: "<svg/>", scale: 2 }],
      ["rag_index_document", { input: { docId: "d1", title: "T", kind: "md", body: "text" } }],
      ["sandbox_run_python", { input: { source: "print(1)" } }],
      ["chat_session_run_ralph_loop", { input: { goal: "g", datasetId: "ds1" } }],
      ["duckdb_snapshot_dataset_version", { datasetId: "ds1" }],
      ["duckdb_list_dataset_versions", { datasetId: "ds1" }],
    ]);
  });
});
