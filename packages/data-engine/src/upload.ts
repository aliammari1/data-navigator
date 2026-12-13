/**
 * Portable dataset upload, naming, format-normalization, and preview metadata
 * helpers. Kept dependency-free so renderer adapters, workers, and packages can
 * share identical rules without host/IPC dependencies.
 */

import type {
  RegisteredDataset,
  RegisteredDatasetColumn,
  RegisteredDatasetWithPreview,
  RejectSummary,
} from "./contracts.js";

export type UploadFileFormat = "csv" | "tsv" | "txt" | "parquet" | "pq";

export interface LoadedUploadColumn {
  name: string;
  type: string;
  /**
   * These are preview-derived values, not full-table statistics.
   * Use `summarizeRegisteredDataset({ datasetId })` for real profiling.
   */
  nullCount: number;
  distinctCount: number;
  min?: number;
  max?: number;
  mean?: number;
  sample: unknown[];
}

export interface LoadedUploadTable {
  /**
   * Kept because callers expect `tableName`.
   * In the dataset model this is the DuckDB view name, not a physical table.
   */
  tableName: string;

  /** Stable dataset id from the DuckDB dataset catalog. */
  datasetId: string;

  /** Content generation assigned by the DuckDB engine on registration/replacement. */
  generation?: string;
  sizeBytes?: number;

  /** Human-readable dataset name. */
  displayName: string;

  format: UploadFileFormat;
  rowCount: number;
  colCount: number;
  columns: LoadedUploadColumn[];
  previewRows: Record<string, unknown>[];

  /** Makes it explicit that the stats in `columns` are based only on preview rows. */
  metadataSource: "preview";

  /**
   * Rejected/coerced rows captured when `storeRejects` was enabled on a CSV
   * import. Present only for CSV imports run with `storeRejects: true`.
   */
  rejects?: RejectSummary;
}

/** Extract the lowercased file extension from a path or filename, ignoring `?`/`#` suffixes. */
export function getUploadFileExtension(filePathOrName: string): string {
  const clean = filePathOrName.split(/[?#]/)[0] ?? filePathOrName;
  const ext = clean.split(".").pop();
  return ext ? ext.toLowerCase() : "";
}

/** Extract the trailing filename segment from a POSIX or Windows path. */
export function getUploadBasename(filePath: string): string {
  return filePath.split(/[\\/]/).pop() || "dataset";
}

/** Remove the final dot-extension from a filename. */
export function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

/** Derive a default human-readable dataset display name from a file path. */
export function defaultUploadDisplayName(filePath: string): string {
  return stripFileExtension(getUploadBasename(filePath)) || "dataset";
}

/** Derive a safe `.parquet` snapshot filename for a registered dataset. */
export function defaultSnapshotFileName(
  dataset: Pick<RegisteredDataset, "id" | "displayName">,
): string {
  const base =
    dataset.displayName
      .replace(/\.[^.]+$/, "")
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .toLowerCase() || dataset.id;

  return `${base}.parquet`;
}

/** Validate and normalize an explicit or path-derived dataset file extension. */
export function normalizeUploadExtension(
  filePath: string,
  explicitExtension?: string,
): UploadFileFormat {
  const ext = String(explicitExtension || getUploadFileExtension(filePath)).toLowerCase();

  if (ext === "csv" || ext === "tsv" || ext === "txt" || ext === "parquet" || ext === "pq") {
    return ext;
  }

  throw new Error(
    `Unsupported dataset file type ".${ext || "unknown"}". Supported files: .csv, .tsv, .txt, .parquet, .pq.`,
  );
}

/** Return true for delimited text dataset formats (`.csv`, `.tsv`, `.txt`). */
export function isCsvLikeUploadFormat(format: string): format is "csv" | "tsv" | "txt" {
  return format === "csv" || format === "tsv" || format === "txt";
}

/** Return true for Parquet dataset formats (`.parquet`, `.pq`). */
export function isParquetUploadFormat(format: string): format is "parquet" | "pq" {
  return format === "parquet" || format === "pq";
}

/** Infer the delimiter for a dataset format, honoring an explicit override. */
export function inferUploadDelimiter(
  format: string,
  explicitDelimiter?: string,
): string | undefined {
  if (explicitDelimiter) {
    return explicitDelimiter;
  }
  if (format === "tsv") {
    return "\t";
  }
  return undefined;
}

/** Sanitize a filename or label into a safe lowercase identifier (max 60 chars). */
export function sanitizeUploadTableName(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/\W/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .toLowerCase()
      .slice(0, 60) || "dataset"
  );
}

/** Infer a coarse column type from preview values using an >80% majority threshold. */
export function inferPreviewColumnType(values: unknown[]): string {
  const nonNull = values.filter((value) => value !== null && value !== undefined && value !== "");

  if (nonNull.length === 0) {
    return "string";
  }

  let numbers = 0;
  let booleans = 0;
  let dates = 0;

  for (const value of nonNull) {
    const text = String(value).trim().toLowerCase();

    if (text === "true" || text === "false") {
      booleans += 1;
    } else if (text !== "" && !Number.isNaN(Number(text))) {
      numbers += 1;
    } else if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
      dates += 1;
    }
  }

  const total = nonNull.length;

  if (numbers / total > 0.8) {
    return "number";
  }
  if (booleans / total > 0.8) {
    return "boolean";
  }
  if (dates / total > 0.8) {
    return "date";
  }

  return "string";
}

/** Compute preview-only column metadata (null/distinct counts, numeric min/max/mean, samples). */
export function buildPreviewColumnMetadata(
  columns: RegisteredDatasetColumn[],
  previewRows: Record<string, unknown>[],
): LoadedUploadColumn[] {
  return columns.map((column) => {
    const values = previewRows.map((row) => row[column.name]);
    const nonNull = values.filter((value) => value !== null && value !== undefined && value !== "");

    const previewType = inferPreviewColumnType(values);
    const numericValues = nonNull
      .map((value) => Number(value))
      .filter((value) => !Number.isNaN(value));

    return {
      name: column.name,
      type: column.type || previewType,
      nullCount: values.length - nonNull.length,
      distinctCount: new Set(nonNull.map((value) => String(value))).size,
      min:
        numericValues.length > 0 && previewType === "number"
          ? Math.min(...numericValues)
          : undefined,
      max:
        numericValues.length > 0 && previewType === "number"
          ? Math.max(...numericValues)
          : undefined,
      mean:
        numericValues.length > 0 && previewType === "number"
          ? numericValues.reduce((sum, value) => sum + value, 0) / numericValues.length
          : undefined,
      sample: nonNull.slice(0, 5),
    };
  });
}

/** Map a registered dataset with preview rows into the app's `LoadedUploadTable` shape. */
export function toLoadedUploadTable(
  dataset: RegisteredDatasetWithPreview,
  format: UploadFileFormat,
  previewLimit: number,
): LoadedUploadTable {
  const previewRows = dataset.previewRows.slice(0, previewLimit);

  return {
    tableName: dataset.viewName,
    datasetId: dataset.id,
    ...(dataset.generation ? { generation: dataset.generation } : {}),
    displayName: dataset.displayName,
    sizeBytes: dataset.sizeBytes,
    format,
    rowCount: dataset.rowCount,
    colCount: dataset.columns.length,
    columns: buildPreviewColumnMetadata(dataset.columns, previewRows),
    previewRows,
    metadataSource: "preview",
    ...(dataset.rejects ? { rejects: dataset.rejects } : {}),
  };
}
