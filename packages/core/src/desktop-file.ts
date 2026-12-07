/** A virtual desktop file placed directly on the virtual workspace (e.g. exported PDF reports). */
export interface DesktopFileVersion {
  id: string;
  timestamp: number;
  label: string;
  size: number;
  dataUrl?: string;
}

export interface DesktopFile {
  id: string;
  name: string;
  kind: "pdf" | "report" | "csv" | "json" | "xlsx" | "pptx" | "docx";
  size: number;
  createdAt: number;
  /** File path in Electron filesystem or local disk */
  path?: string;
  /** Catalog export ID linking to FoldersStore.catalogExports */
  exportId?: string;
  /** Base64 data URL (e.g. data:application/pdf;base64,...) */
  dataUrl?: string;
  /** Snapshot version history for reversible document revisions */
  versionHistory?: DesktopFileVersion[];
  /** Organizational tags for quick categorisation & filtering (e.g. "Finance", "Télécom") */
  tags?: string[];
  /** Structured report metadata for instant executive summaries & DuckDB fact checking */
  metadata?: {
    reportDate?: string;
    totalAmount?: number;
    totalTransactions?: number;
    successRate?: number;
    datasetId?: string;
    summary?: string;
    pageCount?: number;
    kpis?: Array<{ label: string; value: string | number }>;
    findings?: Array<{
      title: string;
      summary: string;
      bullets: string[];
      risk: "low" | "medium" | "high";
    }>;
    actions?: string[];
  };
}
