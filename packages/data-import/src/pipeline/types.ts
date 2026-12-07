import type {
  CsvEncoding,
  LoadedUploadTable,
  RegisteredDataset,
  UploadFileFormat,
} from "@dn/data-engine";
import type { RefreshNotificationResult } from "../session/refresh-coordinator.js";

export type ColType = "number" | "string" | "date" | "boolean" | "unknown";

type DatasetFormat = "csv" | "tsv" | "txt" | "parquet" | "pq";

type DatasetSource = "upload" | "paste" | "transform" | "catalog";

export interface ColMeta {
  name: string;
  type: ColType;
  nullCount: number;
  distinctCount: number;
  min?: number | string;
  max?: number | string;
  mean?: number;
  stddev?: number;
  sample: unknown[];
}

export interface Dataset {
  /**
   * Stable app dataset id.
   *
   * In the new DuckDB model this should match the DuckDB catalog id:
   * app_datasets.id, e.g. "ds_xxxxx".
   */
  id: string;

  /**
   * Human-readable display name.
   */
  name: string;

  /**
   * Compatibility field for older UI code.
   *
   * In the new model this is NOT a physical DuckDB table.
   * It is the DuckDB view name created over the managed Parquet cache.
   */
  tableName: string;

  /**
   * Explicit new-name alias for tableName.
   */
  viewName: string;

  /**
   * Original selected file path, if available.
   */
  sourcePath?: string;

  /**
   * Managed Parquet cache path, if available.
   */
  cachePath?: string;

  source: DatasetSource;
  format: DatasetFormat;
  rowCount: number;
  colCount: number;
  sizeBytes: number;
  columns: ColMeta[];
  tags: string[];
  description: string;
  createdAt: string;
  updatedAt: string;
  parentId?: string;
  transformSql?: string;
  qualityScore: number;
}

/** Host-owned ingestion and domain detection; authorization remains at the host boundary. */
export interface ImportIngestPort {
  loadUploadPathToDuckDB: (
    path: string,
    options: {
      tableName: string;
      fileExtension: UploadFileFormat;
      hasHeader: boolean;
      previewLimit: number;
      encoding?: CsvEncoding;
      storeRejects?: boolean;
    },
  ) => Promise<LoadedUploadTable>;
  summarizeDataset: (request: { datasetId: string }) => Promise<Record<string, unknown>[]>;
  listDatasets: () => Promise<RegisteredDataset[]>;
  getDatasetProfile: (input: { columns: ColMeta[]; fileName: string }) => {
    tags: string[];
    description: string;
    compatible: boolean;
  };
  onImportCommitted: (input: {
    datasetId: string;
    generation: string;
  }) => Promise<RefreshNotificationResult>;
}
