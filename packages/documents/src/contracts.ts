export type ExportFormat = "pdf" | "xlsx" | "pptx" | "docx" | "csv" | "parquet";

export interface DocumentExportMetadata {
  title: string;
  author?: string;
  createdAt: number;
  format: ExportFormat;
  version: string;
}

export interface DocumentExportResult {
  fileName: string;
  bytes: Uint8Array;
  mimeType: string;
  dataUrl?: string;
}
