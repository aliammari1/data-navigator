/**
 * Local-filesystem dataset facade — desktop host adapter.
 *
 * Model:
 * - User picks local CSV / TSV / TXT / Parquet files through native dialogs.
 * - DuckDB host process registers the file as a dataset.
 * - CSV-like files are converted to managed Parquet cache.
 * - Parquet files are copied into managed cache.
 * - Dataset export copies the managed Parquet cache to a user-selected path.
 */

import {
  defaultSnapshotFileName,
  defaultUploadDisplayName,
  getUploadFileExtension,
  inferUploadDelimiter,
  isCsvLikeUploadFormat,
  isParquetUploadFormat,
  type RegisteredDataset,
  type RegisteredDatasetWithPreview,
} from "@dn/data-engine";
import { isElectron, saveFileDialog } from "@/adapters/electron/electron-fs";
import {
  deleteRegisteredDataset,
  exportRegisteredDataset,
  listRegisteredDatasets,
  registerCSVPathDataset,
  registerParquetPathDataset,
} from "./duckdb";

export interface RegisterLocalDatasetOptions {
  filePath: string;
  displayName?: string;
  hasHeader?: boolean;
  delimiter?: string;
  sampleSize?: number;
  previewLimit?: number;
}

export interface ExportDatasetSnapshotOptions {
  datasetId: string;
  defaultPath?: string;
}

function ensureElectron(featureName: string): void {
  if (!isElectron()) {
    throw new Error(`${featureName} requires Electron.`);
  }
}

export async function listLocalDatasets(): Promise<RegisteredDataset[]> {
  ensureElectron("listLocalDatasets");
  return listRegisteredDatasets();
}

// ─── Dataset registration ─────────────────────────────────────────────────────

export async function registerLocalDatasetFile(
  options: RegisterLocalDatasetOptions,
): Promise<RegisteredDatasetWithPreview> {
  ensureElectron("registerLocalDatasetFile");

  const ext = getUploadFileExtension(options.filePath);
  const displayName = options.displayName?.trim() || defaultUploadDisplayName(options.filePath);

  if (isCsvLikeUploadFormat(ext)) {
    return registerCSVPathDataset({
      filePath: options.filePath,
      displayName,
      hasHeader: options.hasHeader ?? true,
      delimiter: inferUploadDelimiter(ext, options.delimiter),
      sampleSize: options.sampleSize,
      previewLimit: options.previewLimit,
    });
  }

  if (isParquetUploadFormat(ext)) {
    return registerParquetPathDataset({
      filePath: options.filePath,
      displayName,
      previewLimit: options.previewLimit,
    });
  }

  throw new Error(
    `Unsupported dataset file type ".${ext || "unknown"}". Supported files: .csv, .tsv, .txt, .parquet, .pq.`,
  );
}

// ─── Dataset export / delete ──────────────────────────────────────────────────

export async function exportDatasetSnapshotFile(
  options: ExportDatasetSnapshotOptions,
): Promise<void> {
  ensureElectron("exportDatasetSnapshotFile");

  const datasets = await listRegisteredDatasets();
  const dataset = datasets.find((item) => item.id === options.datasetId);

  if (!dataset) {
    throw new Error(`Dataset not found: ${options.datasetId}`);
  }

  const savePath = await saveFileDialog({
    title: "Save dataset snapshot",
    defaultPath: options.defaultPath ?? defaultSnapshotFileName(dataset),
    filters: [{ name: "Parquet", extensions: ["parquet"] }],
  });

  if (!savePath) {
    return;
  }

  await exportRegisteredDataset({
    datasetId: dataset.id,
    targetPath: savePath,
  });
}

export async function deleteLocalDataset(datasetId: string): Promise<void> {
  ensureElectron("deleteLocalDataset");

  await deleteRegisteredDataset({
    datasetId,
  });
}
