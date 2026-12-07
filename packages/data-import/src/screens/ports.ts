import type { ImportPipelineContext } from "../pipeline/import-pipeline.js";
import type { Dataset, ImportIngestPort } from "../pipeline/types.js";

/** Metadata-only LAN announcements; actual file transfer remains host-owned. */
export interface ImportSharedFileDrop {
  id: string;
  by: { id: string; name: string };
  name: string;
  size: number;
}

/** Host bindings for the portable importer. Hooks are supplied by the host shell. */
export interface ImportScreenHost extends Omit<ImportPipelineContext, "canUpload" | "encoding"> {
  ingest: ImportIngestPort;
  access: { permissions: { canUpload: boolean } };
  router: { push: (path: string) => void; replace: (path: string) => void; refresh: () => void };
  beginWorkspaceReveal: (path: string) => void;
  collaborationEnabled: boolean;
  windowId: string | null;
  chromelessShell: boolean;
  importLayout: "hero" | "transition" | "standard";
  journeyActive: boolean;
  animationsEnabled: boolean;
  journeyEase: [number, number, number, number];
  getDatasetState: () => { datasets: Dataset[]; activeDatasetId: string | null };
  isTelecomDataset: (dataset: Dataset) => boolean;
  isElectron: () => boolean;
  openFileDialog: (options: {
    title: string;
    properties: ("openFile" | "openDirectory" | "multiSelections")[];
    filters?: { name: string; extensions: string[] }[];
  }) => Promise<string[]>;
  listLocalFilesRecursive: (root: string) => Promise<string[]>;
  getDroppedFilePaths: (files: File[]) => string[];
  subscribeNativeFileDrop: (callback: (paths: string[]) => void) => (() => void) | undefined;
  windowDropEvent: string;
  readSharedFileDrop: () => ImportSharedFileDrop | null;
  isConnected: () => boolean;
  subscribeLAN: (callback: () => void) => () => void;
  subscribeLANRoom: (callback: () => void) => () => void;
  readLANSettings: () => { peer: { id: string } };
  announceFileDrop: (file: { name: string; size: number; type: string }) => void;
  logout: () => Promise<void>;
  useAppCommands: (app: string, commands: Record<string, () => void>) => void;
}
