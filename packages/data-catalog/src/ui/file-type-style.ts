import {
  Database,
  File,
  FileSpreadsheet,
  FileText,
  Folder,
  Hash,
  Presentation,
} from "lucide-react";
import type { ComponentType } from "react";
import type { NodeType } from "../types.js";

export interface FileTypeStyle {
  icon: ComponentType<{ className?: string }>;
  color: string;
  bg: string;
}

export function fileTypeStyle(type: NodeType): FileTypeStyle {
  switch (type) {
    case "folder":
      return { icon: Folder, color: "text-yellow-400", bg: "bg-yellow-500/15" };
    case "csv":
    case "tsv":
    case "txt":
      return {
        icon: FileSpreadsheet,
        color: "text-green-400",
        bg: "bg-green-500/15",
      };
    case "excel":
    case "xlsx":
      return {
        icon: FileSpreadsheet,
        color: "text-emerald-400",
        bg: "bg-emerald-500/15",
      };
    case "pdf":
      return { icon: FileText, color: "text-rose-400", bg: "bg-rose-500/15" };
    case "docx":
      return { icon: FileText, color: "text-blue-400", bg: "bg-blue-500/15" };
    case "pptx":
      return { icon: Presentation, color: "text-orange-400", bg: "bg-orange-500/15" };
    case "parquet":
    case "pq":
      return {
        icon: Database,
        color: "text-indigo-400",
        bg: "bg-indigo-500/15",
      };
    case "duckdb":
      return {
        icon: Database,
        color: "text-purple-400",
        bg: "bg-purple-500/15",
      };
    case "sql":
      return { icon: Hash, color: "text-orange-400", bg: "bg-orange-500/15" };
    default:
      return { icon: File, color: "text-muted-foreground", bg: "bg-muted" };
  }
}
