/**
 * Upload dataset loader — host adapter.
 *
 * Dataset model:
 * - Desktop imports are path-based, not File/ArrayBuffer-based.
 * - DuckDB host process registers the local file as a dataset.
 * - CSV/TSV/TXT files are converted to managed Parquet cache.
 * - Parquet files are copied into managed Parquet cache.
 * - Renderer receives a dataset/view descriptor plus preview rows.
 */

import {
  type CsvEncoding,
  defaultUploadDisplayName,
  inferUploadDelimiter,
  isCsvLikeUploadFormat,
  isParquetUploadFormat,
  type LoadedUploadTable,
  normalizeUploadExtension,
  sanitizeUploadTableName,
  toLoadedUploadTable,
  type UploadFileFormat,
} from "@dn/data-engine";
// Transitional import through the compatibility shim so existing test mocks on
// `@/adapters/duckdb/duckdb` continue to intercept calls until Phase 6 cleanup.
import { registerCSVPathDataset, registerParquetPathDataset } from "@/adapters/duckdb/duckdb";
import type { SupportedExtensions } from "@/shared/types";

export { type LoadedUploadTable, sanitizeUploadTableName, type UploadFileFormat };

export interface LoadUploadPathOptions {
  /**
   * Old callers may pass `tableName`; in the new dataset model it becomes
   * the display name, not a physical DuckDB table name.
   */
  tableName?: string;

  /** Prefer this for new code. */
  displayName?: string;

  fileExtension: SupportedExtensions | UploadFileFormat;
  hasHeader?: boolean;
  delimiter?: string;
  sampleSize?: number;
  previewLimit?: number;

  /**
   * Text encoding for CSV-like imports. The data-import cluster detects this
   * (chardet/BOM sniff); this layer just plumbs it to `read_csv(encoding=...)`.
   */
  encoding?: CsvEncoding;

  /**
   * Capture coerced/skipped rows into a reject summary surfaced on the result.
   */
  storeRejects?: boolean;
}

export interface LoadUploadFileOptions {
  tableName?: string;
  displayName?: string;
  fileExtension: SupportedExtensions | UploadFileFormat;
  hasHeader?: boolean;
  delimiter?: string;
  sampleSize?: number;
  maxRows?: number | null;
  previewLimit?: number;
}

/**
 * Main desktop import path.
 *
 * Use this after selecting a file through the native open dialog.
 */
export async function loadUploadPathToDuckDB(
  filePath: string,
  options: LoadUploadPathOptions,
): Promise<LoadedUploadTable> {
  const format = normalizeUploadExtension(filePath, options.fileExtension);
  const previewLimit = options.previewLimit ?? 100;

  const displayName =
    options.displayName?.trim() || options.tableName?.trim() || defaultUploadDisplayName(filePath);

  if (isCsvLikeUploadFormat(format)) {
    const dataset = await registerCSVPathDataset({
      filePath,
      displayName,
      hasHeader: options.hasHeader ?? true,
      delimiter: inferUploadDelimiter(format, options.delimiter),
      sampleSize: options.sampleSize,
      previewLimit,
      encoding: options.encoding,
      storeRejects: options.storeRejects,
    });

    return toLoadedUploadTable(dataset, format, previewLimit);
  }

  if (isParquetUploadFormat(format)) {
    const dataset = await registerParquetPathDataset({
      filePath,
      displayName,
      previewLimit,
    });

    return toLoadedUploadTable(dataset, format, previewLimit);
  }

  throw new Error(`Unsupported dataset format: ${format}`);
}

/**
 * Browser File objects do not provide a trusted native file path.
 *
 * In the desktop dataset model, importing by File/ArrayBuffer is intentionally
 * not supported because it reintroduces the large IPC-buffer bottleneck.
 */
export async function loadUploadFileToDuckDB(
  file: File,
  options: LoadUploadFileOptions,
): Promise<LoadedUploadTable> {
  const fileName = file.name || "dataset";
  const ext = normalizeUploadExtension(fileName, options.fileExtension);

  throw new Error(
    [
      `File-based upload for ".${ext}" is disabled in the Electron DuckDB pipeline.`,
      "Use a path-based import instead:",
      "const [filePath] = await openLocalFileDialog(...);",
      "await loadUploadPathToDuckDB(filePath, { fileExtension: ext, ...options });",
    ].join(" "),
  );
}
