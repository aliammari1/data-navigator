/**
 * Typed wrapper for Tauri IPC filesystem + DuckDB dataset operations.
 *
 * Injected by Tauri IPC bridge.ts as:
 * - window.desktopFS
 * - window.desktopDuckDB
 *
 * Dataset-only DuckDB model:
 * - No raw SQL from renderer.
 * - No table restore from renderer.
 * - No CSV/JSON buffer upload path.
 * - Renderer registers local file paths selected through Tauri dialogs.
 */

// ─── Filesystem Bridge Types ──────────────────────────────────────────────────

export interface DesktopOpenDialogOptions {
  title?: string;
  filters?: Array<{
    name: string;
    extensions: string[];
  }>;
  properties?: Array<
    | "openFile"
    | "openDirectory"
    | "multiSelections"
    | "showHiddenFiles"
    | "createDirectory"
    | "promptToCreate"
    | "noResolveAliases"
    | "treatPackageAsDirectory"
    | "dontAddToRecent"
  >;
}

export interface DesktopSaveDialogOptions {
  title?: string;
  defaultPath?: string;
  filters?: Array<{
    name: string;
    extensions: string[];
  }>;
}

export interface DesktopFSBridge {
  getDataDir(): Promise<string>;

  readFile(filePath: string): Promise<ArrayBuffer>;

  writeFile(filePath: string, data: ArrayBuffer): Promise<void>;

  deleteFile(filePath: string): Promise<boolean>;

  listFiles(dir?: string): Promise<string[]>;

  listFilesRecursive(dir: string): Promise<string[]>;

  fileExists(filePath: string): Promise<boolean>;

  openDialog(options: DesktopOpenDialogOptions): Promise<{
    canceled: boolean;
    filePaths: string[];
  }>;

  saveDialog(options: DesktopSaveDialogOptions): Promise<{
    canceled: boolean;
    filePath?: string;
  }>;

  /** Resolve a dropped File to its on-disk path (Tauri webUtils). */
  getPathForFile(file: File): string;
}

// ─── DuckDB Dataset Bridge Types ──────────────────────────────────────────────

type DatasetSourceFormat = "csv" | "parquet";

interface RegisteredDatasetColumn {
  name: string;
  type: string;
  nullable: boolean;
}

export interface RegisteredDataset {
  id: string;
  displayName: string;
  viewName: string;
  sourcePath: string;
  sizeBytes?: number;
  cachePath: string;
  sourceFormat: DatasetSourceFormat;
  rowCount: number;
  columns: RegisteredDatasetColumn[];
  createdAt: string;
  updatedAt: string;
}

export interface RegisteredDatasetWithPreview extends RegisteredDataset {
  previewRows: Record<string, unknown>[];
}

export interface QueryMetric {
  sql: string;
  durationMs: number;
  timestamp: number;
  rowCount: number;
}

export interface DuckDBStatus {
  active: boolean;
  dbPath: string | null;
  datasetsDir: string | null;
  readConnections: number;
  pendingReads: number;
  pendingWrites: number;
}

// ─── Window Type ──────────────────────────────────────────────────────────────

// ─── Internal Bridge Accessors ────────────────────────────────────────────────

function fsBridge(): DesktopFSBridge {
  if (typeof window === "undefined") {
    throw new Error("window is not available.");
  }

  const bridge = window.desktopFS;

  if (!bridge) {
    throw new Error("desktopFS not available — ensure the app is running inside Tauri.");
  }

  return bridge;
}

// ─── Runtime Detection ────────────────────────────────────────────────────────

export function isDesktop(): boolean {
  return (
    typeof window !== "undefined" && Boolean(window.desktopFS) && Boolean(window.desktopDuckDB)
  );
}

export function hasDesktopFS(): boolean {
  return typeof window !== "undefined" && Boolean(window.desktopFS);
}

// ─── Filesystem API ───────────────────────────────────────────────────────────

export function getDataDir(): Promise<string> {
  return fsBridge().getDataDir();
}

export function readLocalFile(filePath: string): Promise<ArrayBuffer> {
  return fsBridge().readFile(filePath);
}

export function writeLocalFile(filePath: string, data: ArrayBuffer): Promise<void> {
  return fsBridge().writeFile(filePath, data);
}

export function deleteLocalFile(filePath: string): Promise<boolean> {
  return fsBridge().deleteFile(filePath);
}

export function listLocalFiles(dir?: string): Promise<string[]> {
  return fsBridge().listFiles(dir);
}

export function listLocalFilesRecursive(dir: string): Promise<string[]> {
  return fsBridge().listFilesRecursive(dir);
}

export function localFileExists(filePath: string): Promise<boolean> {
  return fsBridge().fileExists(filePath);
}

export async function openFileDialog(options: DesktopOpenDialogOptions): Promise<string[]> {
  const result = await fsBridge().openDialog(options);
  return result.canceled ? [] : result.filePaths;
}

/**
 * Resolve dropped `File` objects to trusted on-disk paths via Tauri
 * `webUtils.getPathForFile` (File.path was removed in Tauri 41). Returns the
 * paths that resolved; entries that can't be resolved (e.g. web build) are
 * skipped. Enables drag-and-drop import.
 */
export function getDroppedFilePaths(files: File[]): string[] {
  if (!hasDesktopFS()) return [];
  const bridge = fsBridge();
  const paths: string[] = [];
  for (const file of files) {
    try {
      const path = bridge.getPathForFile(file);
      if (path) paths.push(path);
    } catch {
      // ignore files that can't be resolved to a path
    }
  }
  return paths;
}

export async function saveFileDialog(options: DesktopSaveDialogOptions): Promise<string | null> {
  const result = await fsBridge().saveDialog(options);
  return result.canceled || !result.filePath ? null : result.filePath;
}

/**
 * Build a local file path under the app data directory.
 *
 * This is only a string helper. The main process still validates actual
 * filesystem access.
 */
export async function localDataPath(filename: string): Promise<string> {
  const dir = await getDataDir();
  return `${dir}/${filename}`;
}
