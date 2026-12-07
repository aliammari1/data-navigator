import type { ComponentType, ReactNode } from "react";
import type { MoudirArtifact } from "../client/moudir-chat-store.js";

export type ChatColumnType = "number" | "string" | "date" | "boolean" | "unknown";

export interface ChatDatasetColumn {
  name: string;
  type: ChatColumnType;
  nullCount: number;
  distinctCount: number;
  min?: number | string;
  max?: number | string;
  mean?: number;
  stddev?: number;
  sample: unknown[];
}

/** Dataset fields the chat UI reads. Host datasets are structurally assignable. */
export interface ChatDataset {
  id: string;
  name: string;
  tableName: string;
  viewName: string;
  rowCount: number;
  colCount: number;
  columns: ChatDatasetColumn[];
  description: string;
  tags: string[];
}

export interface ChatModelCapabilities {
  tools: boolean;
}

export interface ChatModelRecord {
  key: string;
  lane: string;
  label: string;
  family: string;
  sizeLabel: string;
  downloadMb: number;
  capabilities: ChatModelCapabilities;
  capabilityNote?: string;
  state: "present" | "missing" | "unknown";
}

export interface ChatModelDownloadState {
  /** 0–100, or -1 when total is unknown. */
  percent: number;
  active: boolean;
  error: string | null;
}

export interface ChatPyodideStatus {
  ready: boolean;
  version: string;
  installedBytes: number;
  totalBytes: number;
  downloading: boolean;
}

export interface ChatPyodideRunResult {
  stdout: string;
  stderr: string;
  value: string | null;
  durationMs: number;
  timedOut: boolean;
  error: string | null;
}

export interface ChatDragPayload {
  kind: string;
  id: string;
  label?: string;
  tableName?: string;
  meta?: Record<string, unknown>;
}

export interface ChatWindowDropDetail {
  windowId?: string;
  appId?: string;
  payload?: ChatDragPayload | null;
  files?: File[];
}

/** Desktop file as attached to the composer from a drag payload. */
export interface ChatDesktopFile {
  id: string;
  name: string;
  dataUrl?: string;
  kind: string;
  metadata?: Record<string, unknown>;
}

/** Host UI surface the chat components render against (stores, desktop shell, sandbox). */
export interface MoudirChatUiPorts {
  datasets: {
    useActiveDatasetId(): string | null;
    useDatasets(): ChatDataset[];
    getState(): { activeDatasetId: string | null; datasets: ChatDataset[] };
    setActiveDataset(datasetId: string): void;
  };
  models: {
    /** Offline model file name currently selected, and its setter. */
    useActiveModel(): { model: string | null; setModel(model: string): void };
    useModelStatus(): {
      records: ChatModelRecord[];
      downloads: Record<string, ChatModelDownloadState>;
      download(key: string): Promise<void>;
      cancel(key: string): Promise<void>;
    };
    useIsOnline(): boolean;
    showModelRequiredDialog(reason?: string): void;
    defaultModel: string;
  };
  queries: {
    runReadOnlyQuery(sql: string): Promise<Record<string, unknown>[]>;
  };
  dashboard: {
    useChartPinning(): {
      pin(widgetId: string, title: string): void;
      unpin(widgetId: string, title: string): void;
    };
  };
  settings: {
    useEnableSandbox(): boolean;
  };
  clipboard: {
    copyText(text: string): Promise<void>;
  };
  pyodide: {
    getStatus(): Promise<ChatPyodideStatus | null>;
    download(): Promise<ChatPyodideStatus | null>;
    cancelDownload(): Promise<void>;
    onDownloadProgress(
      callback: (progress: { file: string; received: number; total: number }) => void,
    ): () => void;
    useSandbox(): {
      run(source: string): Promise<ChatPyodideRunResult>;
      isRunning: boolean;
    };
  };
  desktop: {
    useWindowId(): string | null;
    useAppCommands(
      appId: string,
      handlers: Record<string, (payload?: unknown) => void | Promise<void>>,
      options?: { windowId?: string | null },
    ): void;
    readDrag(event: DragEvent | React.DragEvent): ChatDragPayload | null;
    windowDropEvent: string;
    /** Side-pane canvas for artifacts promoted from the chat. */
    Canvas: ComponentType<{ artifact: MoudirArtifact; onClose: () => void }>;
  };
  /** Gate that mounts children only while the runtime is Online. */
  OnlineModeGate: ComponentType<{
    children: ReactNode;
    title?: string;
    description?: string;
    compact?: boolean;
    inline?: boolean;
    className?: string;
  }>;
}
