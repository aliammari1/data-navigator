/**
 * DuckDB public renderer adapter API.
 *
 * Dataset mental model:
 * - CSV / Parquet files are registered as datasets.
 * - DuckDB main process converts CSV to managed Parquet cache.
 * - DuckDB exposes each dataset through a stable view.
 * - Renderer code should use dataset IDs, not raw table names or SQL.
 */

import type {
  CsvEncoding,
  DatasetOnlyInput,
  ExportDatasetInput,
  RegisterCSVPathDatasetInput,
  RegisteredDataset,
  RegisteredDatasetColumn,
  RegisteredDatasetWithPreview,
  RegisterParquetPathDatasetInput,
  RejectError,
  RejectSummary,
} from "@dn/data-engine";
import { duckdbClient } from "./duckdb-client";

export type {
  CsvEncoding,
  DatasetOnlyInput,
  ExportDatasetInput,
  RegisterCSVPathDatasetInput,
  RegisteredDataset,
  RegisteredDatasetColumn,
  RegisteredDatasetWithPreview,
  RegisterParquetPathDatasetInput,
  RejectError,
  RejectSummary,
};

// ─── Dataset Registration ─────────────────────────────────────────────────────

export async function registerCSVPathDataset(
  input: RegisterCSVPathDatasetInput,
): Promise<RegisteredDatasetWithPreview> {
  return duckdbClient.registerCSVPathDataset(input);
}

export async function registerParquetPathDataset(
  input: RegisterParquetPathDatasetInput,
): Promise<RegisteredDatasetWithPreview> {
  return duckdbClient.registerParquetPathDataset(input);
}

// ─── Dataset Reads ────────────────────────────────────────────────────────────

export async function listRegisteredDatasets(): Promise<RegisteredDataset[]> {
  return duckdbClient.listDatasets();
}

// ─── Dataset Export / Delete ──────────────────────────────────────────────────

export async function exportRegisteredDataset(input: ExportDatasetInput): Promise<void> {
  await duckdbClient.exportDataset(input);
}

export async function deleteRegisteredDataset(input: DatasetOnlyInput): Promise<void> {
  await duckdbClient.deleteDataset(input);
}

export async function runReadOnlyQuery(sql: string): Promise<Record<string, unknown>[]> {
  return duckdbClient.runReadOnlyQuery(sql);
}

// ─── Re-exports: portable SQL helpers ─────────────────────────────────────────

export { quoteIdent } from "@dn/data-engine";
