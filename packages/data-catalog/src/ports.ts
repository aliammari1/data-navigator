import type { ZodType } from "zod";
import type {
  CatalogDataset,
  CatalogExport,
  CatalogFolder,
  CatalogTargetApp,
  CatalogWindowDropDetail,
} from "./types.js";

/** Read-only SQL preview query port injected by the host runtime. */
export type CatalogPreviewQueryPort = (sql: string) => Promise<Record<string, unknown>[]>;

/** Progress payload reported by the host AI runtime during auto-organization. */
export interface CatalogAIProgress {
  status?: string;
  progress?: number;
  message?: string;
}

/** Structured-generation AI port injected for AI-assisted folder organization. */
export interface CatalogAIOrganizePort {
  generateStructured: <T>(
    request: {
      system: string;
      prompt: string;
      temperature?: number;
    },
    schema: ZodType<T>,
  ) => Promise<T>;
  progress?: CatalogAIProgress | null;
}

/** Optional toast notification callbacks injected by the host shell. */
export interface CatalogNotifyPort {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (
    message: string,
    options?: {
      action?: {
        label: string;
        onClick: () => void;
      };
    },
  ) => void;
}

/** Minimal desktop file reference resolved when a desktop file is dropped onto the catalog. */
export interface CatalogDesktopFileRef {
  id: string;
  kind: string;
}

/** Drop event detail delivered by the host window manager to the catalog screen. */
export type CatalogWindowDropHandler = (detail: CatalogWindowDropDetail) => void;

/** Menu command handler registered by the catalog screen with the host command bus. */
export type CatalogCommandHandler = (payload: unknown) => void;

/**
 * Host dependencies injected into the portable `FoldersScreen`.
 *
 * State and mutations come from the single app-owned stores
 * (`data-navigator-folders`, `data-navigator-datasets`); the package never
 * instantiates a store of its own.
 */
export interface CatalogHostPorts {
  datasets: CatalogDataset[];
  folders: CatalogFolder[];
  datasetFolderMap: Record<string, string | null>;
  starredDatasets: string[];
  catalogExports: CatalogExport[];

  // Store mutations
  addFolder: (folder: Omit<CatalogFolder, "createdAt">) => void;
  removeFolder: (id: string) => void;
  renameFolder: (id: string, name: string) => void;
  starFolder: (id: string) => void;
  moveFolder: (id: string, newParentId: string | null) => void;
  setFolderColor: (id: string, color: string) => void;
  moveDataset: (datasetId: string, folderId: string | null) => void;
  removeDataset: (datasetId: string) => void;
  removeDatasetFromMap: (datasetId: string) => void;
  starDataset: (datasetId: string) => void;
  setActiveDataset: (datasetId: string) => void;
  removeCatalogExport: (id: string) => void;

  // Runtime & navigation ports
  runReadOnlyQuery: CatalogPreviewQueryPort;
  ai: CatalogAIOrganizePort;
  /** Opens a host app in place; returns true when the host claimed the open. */
  openApp: (appId: CatalogTargetApp, props?: Record<string, unknown>) => boolean;
  /** Classic (non-windowed) navigation fallback. */
  navigate: (route: string) => void;
  askMoudir: (datasetName: string, datasetId?: string) => void;
  askMoudirMultiple: (datasets: Array<{ id: string; name: string }>) => void;
  deleteLocalFile: (path: string) => Promise<boolean>;
  notify: CatalogNotifyPort;
  windowId?: string | null;
  /** Subscribes to cross-window drops; returns an unsubscribe function. */
  subscribeWindowDrop: (handler: CatalogWindowDropHandler) => () => void;
  resolveDesktopFile: (id: string) => CatalogDesktopFileRef | undefined;
  /** Registers menu-bus commands for the screen (called as a React hook). */
  useMenuCommands: (handlers: Record<string, CatalogCommandHandler>) => void;
}
