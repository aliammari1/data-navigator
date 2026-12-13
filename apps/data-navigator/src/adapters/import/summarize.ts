import { fetchFullTableColumnInfo as fetchPortable } from "@dn/data-import/pipeline";
import type { ColumnInfo } from "@dn/data-import/session";
import { importIngest } from "@/adapters/import/ingest";

export { mapDuckTypeToColumnInfoType, summarizeRowsToColumnInfo } from "@dn/data-import/pipeline";
export function fetchFullTableColumnInfo(
  datasetId: string,
  rowCount: number,
  previewSamples: Map<string, unknown[]>,
): Promise<ColumnInfo[] | null> {
  return fetchPortable(datasetId, rowCount, previewSamples, importIngest);
}
