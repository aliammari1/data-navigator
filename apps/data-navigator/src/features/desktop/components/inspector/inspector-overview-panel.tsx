"use client";

import {
  Activity,
  Check,
  Copy,
  FileText,
  FolderClosed,
  Loader2,
  Sparkles,
  Table,
} from "lucide-react";
import { motion } from "motion/react";
import type { Dataset } from "@/core/stores/data-store";
import type { CatalogFolder } from "@/core/stores/folders-store";
import type { DesktopSelection } from "@/features/desktop/core/context-bus";
import { formatBytes } from "@/shared/format";
import { formatMetaValue, getQualityStatus } from "./inspector-types";

export interface InspectorOverviewPanelProps {
  datasetEntity: Dataset | null;
  selection: DesktopSelection;
  colTypesSummary: Record<string, number> | null;
  folderData: {
    folder: CatalogFolder | null;
    count: number;
    totalSize: number;
    totalRows: number;
  } | null;
  metaEntries: [string, unknown][];
  explaining: boolean;
  explainError: string | null;
  explanation: string | null;
  copied: boolean;
  onExplain: () => void;
  onCopyExplanation: () => void;
  onOpenApp: (appId: string, options?: { title?: string; props?: Record<string, unknown> }) => void;
  onAskMoudir: (customPrompt?: string) => void;
}

export function InspectorOverviewPanel({
  datasetEntity,
  selection,
  colTypesSummary,
  folderData,
  metaEntries,
  explaining,
  explainError,
  explanation,
  copied,
  onExplain,
  onCopyExplanation,
  onOpenApp,
  onAskMoudir,
}: InspectorOverviewPanelProps) {
  const qualityInfo = datasetEntity ? getQualityStatus(datasetEntity.qualityScore ?? 100) : null;

  return (
    <>
      {/* Dataset Real Metrics */}
      {datasetEntity && (
        <div className="flex flex-col gap-2">
          <h3
            className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            style={{ color: "var(--glass-text-dim)" }}
          >
            Métriques globales
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div
              className="flex flex-col rounded-lg border p-2.5"
              style={{
                background: "var(--glass-bg)",
                borderColor: "var(--glass-hairline)",
              }}
            >
              <span className="text-[10px] text-muted-foreground">Lignes</span>
              <span className="text-sm font-bold">
                {datasetEntity.rowCount.toLocaleString("fr-FR")}
              </span>
            </div>
            <div
              className="flex flex-col rounded-lg border p-2.5"
              style={{
                background: "var(--glass-bg)",
                borderColor: "var(--glass-hairline)",
              }}
            >
              <span className="text-[10px] text-muted-foreground">Colonnes</span>
              <span className="text-sm font-bold">{datasetEntity.colCount}</span>
            </div>
            <div
              className="flex flex-col rounded-lg border p-2.5"
              style={{
                background: "var(--glass-bg)",
                borderColor: "var(--glass-hairline)",
              }}
            >
              <span className="text-[10px] text-muted-foreground">Taille</span>
              <span className="text-sm font-bold">{formatBytes(datasetEntity.sizeBytes)}</span>
            </div>
            <div
              className="flex flex-col rounded-lg border p-2.5"
              style={{
                background: "var(--glass-bg)",
                borderColor: "var(--glass-hairline)",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">Qualité</span>
                {qualityInfo && (
                  <span
                    className="rounded px-1.5 py-0.2 text-[9px] font-semibold"
                    style={{ color: qualityInfo.color, background: qualityInfo.bg }}
                  >
                    {qualityInfo.label}
                  </span>
                )}
              </div>
              <span className="text-sm font-bold">
                {datasetEntity.qualityScore != null ? `${datasetEntity.qualityScore}%` : "—"}
              </span>
            </div>
          </div>

          {/* Column Types Breakdown */}
          {colTypesSummary && (
            <div
              className="flex flex-wrap items-center gap-1.5 rounded-lg border p-2"
              style={{
                background: "var(--glass-bg)",
                borderColor: "var(--glass-hairline)",
              }}
            >
              <Table className="size-3 text-muted-foreground" />
              {Object.entries(colTypesSummary).map(([type, count]) => (
                <span
                  key={type}
                  className="rounded bg-foreground/5 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                >
                  {count} {type}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* File Details (PDF/Document) */}
      {selection.kind === "file" && (
        <div className="flex flex-col gap-2.5">
          <h3
            className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            style={{ color: "var(--glass-text-dim)" }}
          >
            Détails du document
          </h3>
          <div
            className="flex flex-col gap-2 rounded-xl border p-3"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-hairline)",
            }}
          >
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Format</span>
              <span className="font-semibold uppercase">
                {(selection.meta?.kind as string) || "PDF"}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Taille</span>
              <span className="font-semibold">
                {formatBytes((selection.meta?.size as number) || 0)}
              </span>
            </div>
            {Boolean(selection.meta?.metadata) && (
              <div className="mt-1 flex flex-col gap-1 border-t pt-2 text-[11px]">
                <span className="font-medium text-foreground">Métadonnées extraites</span>
                <span className="text-muted-foreground">
                  Prêt pour audit et analyse avec le Copilot Moudir.
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onOpenApp("pdf-viewer", {
                  title: selection.label,
                  props: { fileId: selection.id, initialTab: "viewer" },
                })
              }
              className="flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:opacity-95"
            >
              <FileText className="size-3.5" />
              <span>Ouvrir PDF</span>
            </button>
            <button
              type="button"
              onClick={() => onAskMoudir()}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/20"
            >
              <Sparkles className="size-3.5" />
              <span>IA Moudir</span>
            </button>
          </div>
        </div>
      )}

      {/* Folder Real Metrics */}
      {folderData && (
        <div className="flex flex-col gap-2">
          <h3
            className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            style={{ color: "var(--glass-text-dim)" }}
          >
            Contenu du dossier
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div
              className="flex flex-col rounded-lg border p-2.5"
              style={{
                background: "var(--glass-bg)",
                borderColor: "var(--glass-hairline)",
              }}
            >
              <span className="text-[10px] text-muted-foreground">Fichiers inclus</span>
              <span className="text-sm font-bold">{folderData.count}</span>
            </div>
            <div
              className="flex flex-col rounded-lg border p-2.5"
              style={{
                background: "var(--glass-bg)",
                borderColor: "var(--glass-hairline)",
              }}
            >
              <span className="text-[10px] text-muted-foreground">Volume total</span>
              <span className="text-sm font-bold">{formatBytes(folderData.totalSize)}</span>
            </div>
          </div>
        </div>
      )}

      {/* General Metadata if no dataset entity */}
      {!datasetEntity && !folderData && metaEntries.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3
            className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            style={{ color: "var(--glass-text-dim)" }}
          >
            Détails techniques
          </h3>
          <dl className="flex flex-col gap-1">
            {metaEntries.map(([key, value]) => (
              <div
                key={key}
                className="flex items-baseline justify-between gap-3 rounded-md px-2.5 py-1.5"
                style={{ background: "var(--glass-bg)" }}
              >
                <dt className="shrink-0 text-[11px] text-muted-foreground">{key}</dt>
                <dd
                  className="truncate text-right text-[11px] font-medium"
                  title={formatMetaValue(value)}
                >
                  {formatMetaValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Inline Quick AI Explanation */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onExplain}
          disabled={explaining}
          className="flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-60"
          style={{
            borderColor: "var(--glass-border)",
            background: "var(--glass-bg)",
          }}
        >
          {explaining ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Activity className="size-3.5 text-primary" />
          )}
          {explaining ? "Synthèse en cours…" : "Générer un aperçu instantané IA"}
        </button>

        {explainError && (
          <p className="rounded-md bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
            {explainError}
          </p>
        )}

        {explanation && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative rounded-lg border p-3 text-[12px] leading-relaxed"
            style={{
              borderColor: "var(--glass-hairline)",
              background: "var(--glass-bg)",
              color: "var(--glass-text)",
            }}
          >
            <p>{explanation}</p>
            <button
              type="button"
              onClick={onCopyExplanation}
              className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {copied ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
              {copied ? "Copié" : "Copier le texte"}
            </button>
          </motion.div>
        )}
      </div>

      {/* Navigation Shortcuts */}
      <div
        className="flex flex-col gap-1.5 border-t pt-3"
        style={{ borderColor: "var(--glass-hairline)" }}
      >
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Outils associés
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onOpenApp("telecom")}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors hover:bg-foreground/10"
            style={{
              borderColor: "var(--glass-hairline)",
              background: "var(--glass-bg)",
            }}
          >
            <FileText className="size-3.5 text-primary" />
            <span className="truncate">Rapport Télécom</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenApp("folders")}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors hover:bg-foreground/10"
            style={{
              borderColor: "var(--glass-hairline)",
              background: "var(--glass-bg)",
            }}
          >
            <FolderClosed className="size-3.5 text-primary" />
            <span className="truncate">Catalogue</span>
          </button>
        </div>
      </div>
    </>
  );
}
