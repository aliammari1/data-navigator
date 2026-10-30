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
