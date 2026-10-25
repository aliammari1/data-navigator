export type ImportFileType = "csv" | "tsv" | "json" | "parquet" | "excel";

export interface ColumnPreview {
  name: string;
  inferredType: "string" | "number" | "boolean" | "date" | "unknown";
  sampleValues: unknown[];
  nullCount: number;
}

export interface IngestionProfile {
  fileName: string;
  fileSizeBytes: number;
  detectedDelimiter: string;
  hasHeader: boolean;
  columns: ColumnPreview[];
  estimatedRowCount: number;
}
