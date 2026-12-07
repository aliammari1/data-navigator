import { createTelecomEnrichedView } from "@dn/telecom/domain/queries";
import { DEFAULT_TELECOM_SPEC } from "@dn/telecom/domain/telecom-spec-default";
import type { ColumnMapping } from "@dn/telecom/domain/types";
import { registerLocalDatasetFile } from "@/adapters/duckdb/duckdb-fs";
import { localDataPath, writeLocalFile } from "@/adapters/electron/electron-fs";
import "./query-host";

function textToArrayBuffer(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text);
  const buffer = new ArrayBuffer(bytes.byteLength);

  new Uint8Array(buffer).set(bytes);

  return buffer;
}

function safeTelecomReportName(): string {
  return `telecom_report_${Date.now()}`;
}

/** Writes a report CSV to local storage, registers it as a dataset and builds the enriched view. */
export async function loadReportCSV(
  csvContent: string,
  mapping?: ColumnMapping,
): Promise<{
  datasetId: string;
  tableName: string;
  viewName: string;
  rowCount: number;
  columns: string[];
}> {
  const displayName = safeTelecomReportName();
  const filePath = await localDataPath(`imports/${displayName}.csv`);

  await writeLocalFile(filePath, textToArrayBuffer(csvContent));

  const dataset = await registerLocalDatasetFile({
    filePath,
    displayName,
    hasHeader: true,
    delimiter: DEFAULT_TELECOM_SPEC.dailyReport.delimiter,
    previewLimit: 100,
  });

  const viewName = dataset.viewName;

  if (mapping) {
    try {
      await createTelecomEnrichedView(viewName, mapping);
    } catch (error) {
      console.warn("[loadReportCSV] Failed to create enriched view:", error);
    }
  }

  return {
    datasetId: dataset.id,
    tableName: viewName,
    viewName,
    rowCount: dataset.rowCount,
    columns: dataset.columns.map((column) => column.name),
  };
}
