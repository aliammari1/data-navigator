import type { EChartsOption } from "./echarts-core.js";

/**
 * RPC contract exposed by the host offscreen chart worker via Comlink.
 */
export interface ChartWorkerApi {
  init(
    id: number,
    canvas: OffscreenCanvas,
    dpr: number,
    width: number,
    height: number,
    theme?: string,
  ): void | Promise<void>;
  setOption(id: number, option: EChartsOption, notMerge?: boolean): void | Promise<void>;
  render(
    id: number,
    canvas: OffscreenCanvas,
    option: EChartsOption,
    dpr: number,
    width: number,
    height: number,
    theme?: string,
  ): void | Promise<void>;
  resize(id: number, width: number, height: number): void | Promise<void>;
  showTip(id: number, x: number, y: number): void | Promise<void>;
  hideTip(id: number): void | Promise<void>;
  getDataURL(
    id: number,
    pixelRatio?: number,
    backgroundColor?: string,
  ): string | undefined | Promise<string | undefined>;
  renderToSVGString(option: EChartsOption, width: number, height: number): string | Promise<string>;
  renderToPNGDataURL(
    option: EChartsOption,
    width: number,
    height: number,
    pixelRatio?: number,
    backgroundColor?: string,
  ): string | Promise<string>;
  dispose(id: number): void | Promise<void>;
}

/**
 * Narrow host port for constructing the chart Web Worker without package-to-app URLs.
 */
export interface ChartWorkerFactory {
  readonly createWorker: () => Worker;
}

/**
 * Narrow host port for executing read-only SQL queries backing visualizations.
 */
export interface ChartQueryExecutor {
  readonly executeQuery: <TRow = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ) => Promise<TRow[]>;
}

/**
 * Supported binary document export kinds handled by `saveBytes`.
 */
export type ExportKind = "pdf" | "xlsx" | "docx" | "pptx";

/**
 * Result returned by `saveBytes` after attempting a native or browser download save.
 */
export interface SaveResult {
  saved: boolean;
  path?: string;
}

/**
 * Event broadcast to `onDocumentSaved` subscribers after a successful export save.
 */
export interface SavedDocumentEvent {
  name: string;
  kind: ExportKind;
  path: string;
  sourcePath?: string;
  size: number;
  bytes: ArrayBuffer;
  mimeType: string;
}

/**
 * Listener callback registered via `onDocumentSaved`.
 */
export type SavedDocumentListener = (event: SavedDocumentEvent) => void;

/**
 * File dialog filter descriptor passed to `ChartBytesSaver.saveDialog`.
 */
export interface ChartBytesSaveFilter {
  name: string;
  extensions: string[];
}

/**
 * Narrow host port for saving exported binary files via native desktop dialogs/FS.
 */
export interface ChartBytesSaver {
  readonly isAvailable: () => boolean;
  readonly saveDialog: (options: {
    defaultPath: string;
    filters: ChartBytesSaveFilter[];
  }) => Promise<string | null>;
  readonly writeFile: (filePath: string, bytes: ArrayBuffer) => Promise<void>;
}
