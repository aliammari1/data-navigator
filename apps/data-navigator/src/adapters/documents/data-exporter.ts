import {
  exportDatasetToCsv as exportCsv,
  exportDatasetToJson as exportJson,
} from "@dn/documents/data-exporter";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";

export {
  copyToClipboard,
  escapeCsvCell,
  exportRowsToCsv,
  rowsToCsv,
} from "@dn/documents/data-exporter";

export function exportDatasetToCsv(tableNameOrId: string, filename?: string): Promise<void> {
  return exportCsv(runReadOnlyQuery, tableNameOrId, filename);
}

export function exportDatasetToJson(tableNameOrId: string, filename?: string): Promise<void> {
  return exportJson(runReadOnlyQuery, tableNameOrId, filename);
}
