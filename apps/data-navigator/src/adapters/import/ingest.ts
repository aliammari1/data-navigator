import type { ImportIngestPort } from "@dn/data-import/pipeline";
import { getTelecomDatasetProfile } from "@dn/telecom/domain/dataset-detection";
import { duckdbClient } from "@/adapters/duckdb/duckdb-client";
import { loadUploadPathToDuckDB } from "@/adapters/duckdb/upload-to-duckdb";
import { operationsRefreshCoordinator } from "./refresh-coordinator";

/** The existing engine, domain detector and refresh coordinator remain host-owned. */
export const importIngest: ImportIngestPort = {
  loadUploadPathToDuckDB,
  summarizeDataset: (request) => duckdbClient.summarizeDataset(request),
  listDatasets: () => duckdbClient.listDatasets(),
  getDatasetProfile: getTelecomDatasetProfile,
  onImportCommitted: (input) => operationsRefreshCoordinator.onImportCommitted(input),
};
