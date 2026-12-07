export type NodeType =
  | "folder"
  | "csv"
  | "tsv"
  | "txt"
  | "excel"
  | "parquet"
  | "pq"
  | "duckdb"
  | "sql"
  | "json"
  | "pdf"
  | "xlsx"
  | "pptx"
  | "docx";

export interface FSNode {
  id: string;
  name: string;
  type: NodeType;
  parentId: string | null;
  size: number;
  rowCount?: number;
  colCount?: number;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
  starred: boolean;
  quality?: number;
  description?: string;
  color?: string;
  localPath?: string;
}

export interface FlatRow {
  node: FSNode;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

export type SortKey = "name" | "size" | "updated" | "quality";

/** A folder record stored in the catalog (not a dataset, just a container). */
export interface CatalogFolder {
  id: string;
  name: string;
  parentId: string | null;
  starred: boolean;
  color?: string;
  createdAt: string;
}

/** A managed exported document tracked in the catalog. */
export interface CatalogExport {
  id: string;
  name: string;
  kind: "pdf" | "xlsx" | "pptx" | "docx";
  path: string;
  sourcePath?: string;
  sourceType?: string;
  size: number;
  createdAt: string;
}

/** Column metadata shape consumed by catalog previews and temporal analysis. */
export interface CatalogDatasetColumn {
  name: string;
  type: string;
  nullCount: number;
  distinctCount: number;
  min?: number | string;
  max?: number | string;
  mean?: number;
  sample?: unknown[];
}

/** Portable dataset metadata shape consumed by catalog views and organizers. */
export interface CatalogDataset {
  id: string;
  name: string;
  viewName: string;
  format: string;
  rowCount: number;
  colCount: number;
  sizeBytes: number;
  columns: CatalogDatasetColumn[];
  tags: string[];
  description?: string;
  createdAt: string;
  updatedAt: string;
  qualityScore: number;
  sourcePath?: string;
}

/** Target host apps opened from catalog actions. */
export type CatalogTargetApp =
  | "upload"
  | "telecom"
  | "moudir"
  | "moudir-chat"
  | "pdf-viewer"
  | "document-editor";

/** Cross-window drag payload emitted by catalog items. */
export interface CatalogDragPayload {
  kind: "folder" | "dataset" | "file";
  id: string;
  label: string;
  meta?: Record<string, unknown>;
}

/** Cross-window drop event detail handled by the catalog screen. */
export interface CatalogWindowDropDetail {
  windowId?: string;
  appId?: string;
  payload?: CatalogDragPayload;
}
