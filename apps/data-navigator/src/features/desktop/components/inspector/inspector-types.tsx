"use client";

import {
  BarChart3,
  Columns3,
  Database,
  FileText,
  FolderClosed,
  Gauge,
  Layers,
  Sparkles,
} from "lucide-react";
import type { DesktopSelectionKind } from "@/features/desktop/core/context-bus";

export type InspectorTab = "overview" | "data" | "profiling" | "tools";

export interface InspectorProps {
  open: boolean;
  onClose: () => void;
  dockSide?: "left" | "right";
  onToggleDockSide?: () => void;
}

export const KIND_LABEL: Record<Exclude<DesktopSelectionKind, null>, string> = {
  dataset: "Jeu de données",
  folder: "Dossier",
  chart: "Graphique",
  kpi: "Indicateur",
  column: "Colonne",
  window: "Fenêtre",
  file: "Document PDF",
};

export function KindIcon({ kind }: { kind: DesktopSelectionKind }) {
  const className = "size-4 text-[hsl(var(--glass-accent))]";
  switch (kind) {
    case "dataset":
      return <Database className={className} />;
    case "folder":
      return <FolderClosed className={className} />;
    case "chart":
      return <BarChart3 className={className} />;
    case "kpi":
      return <Gauge className={className} />;
    case "column":
      return <Columns3 className={className} />;
    case "window":
      return <Layers className={className} />;
    case "file":
      return <FileText className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function formatMetaValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Oui" : "Non";
  if (typeof value === "number") return value.toLocaleString("fr-FR");
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return `${value.length} élément(s)`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export interface QualityStatus {
  label: string;
  color: string;
  bg: string;
}

export function getQualityStatus(score: number): QualityStatus {
  if (score >= 90) return { label: "Excellent", color: "#10b981", bg: "rgba(16, 185, 129, 0.15)" };
  if (score >= 70) return { label: "Bon", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.15)" };
  if (score >= 50) return { label: "Moyen", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.15)" };
  return { label: "À vérifier", color: "#ef4444", bg: "rgba(239, 68, 68, 0.15)" };
}
