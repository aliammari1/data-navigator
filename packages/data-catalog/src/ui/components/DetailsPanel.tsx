"use client";

import { BarChart3, Eye, Folder, Pencil, Sparkles, Star } from "lucide-react";
import { formatBytes, qualityColor } from "../../model/format.js";
import type { FSNode } from "../../types.js";
import { fileTypeStyle } from "../file-type-style.js";

const ROOT_ID = "root";

export interface DetailsPanelProps {
  node: FSNode | undefined;
  childCount?: number;
  folderSize?: number;
  onOpen: (node: FSNode) => void;
  onStar: (id: string) => void;
  onRename: (node: FSNode) => void;
  onPreview?: (id: string) => void;
  onOpenReport?: (id: string) => void;
  onAskMoudir?: (name: string) => void;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium">{value}</dd>
    </div>
  );
}

export function DetailsPanel({
  node,
  childCount,
  folderSize,
  onOpen,
  onStar,
  onRename,
  onPreview,
  onOpenReport,
  onAskMoudir,
}: DetailsPanelProps) {
  if (!node) {
    return (
      <div className="flex flex-col gap-3">
        <div className="border-b border-border pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Inspecteur
        </div>
        <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          Sélectionnez un dossier ou un jeu de données pour inspecter ses détails.
        </div>
      </div>
    );
  }
  const isFolder = node.type === "folder";
  const style = fileTypeStyle(node.type);
  const Icon = isFolder ? Folder : style.icon;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between border-b border-border pb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Inspecteur
        </span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono uppercase text-muted-foreground">
          {isFolder ? "Dossier" : `${node.type.toUpperCase()}`}
        </span>
      </div>

      <div className="flex items-start gap-3">
        <div
          className={`rounded-lg p-2.5 shrink-0 ${isFolder ? "" : style.bg}`}
          style={isFolder ? { backgroundColor: `${node.color ?? "#1E40AF"}1f` } : undefined}
        >
          <Icon
            className={`h-6 w-6 ${isFolder ? "" : style.color}`}
            style={isFolder ? { color: node.color ?? "#1E40AF" } : undefined}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="break-words text-sm font-semibold leading-snug">{node.name}</div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {isFolder
              ? "Dossier de données"
              : node.localPath
                ? "Document exporté"
                : `${node.type.toUpperCase()} · ${node.colCount ?? 0} colonnes`}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card/60 p-2.5">
        <dl className="space-y-2 text-xs">
          {isFolder ? (
            <>
              <Row label="Éléments" value={`${childCount ?? 0}`} />
              <Row label="Taille totale" value={formatBytes(folderSize ?? 0)} />
            </>
          ) : (
            <>
              {node.rowCount !== undefined && (
                <Row label="Lignes" value={node.rowCount.toLocaleString("fr-FR")} />
              )}
              {node.colCount !== undefined && <Row label="Colonnes" value={`${node.colCount}`} />}
              <Row label="Taille" value={formatBytes(node.size)} />
              {node.quality !== undefined && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Qualité des données</dt>
                    <dd
                      className="font-mono font-semibold"
                      style={{ color: qualityColor(node.quality) }}
                    >
                      {(node.quality * 100).toFixed(0)}%
                    </dd>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-accent">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${node.quality * 100}%`,
                        backgroundColor: qualityColor(node.quality),
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
          <Row label="Modifié le" value={node.updatedAt.toLocaleDateString("fr-FR")} />
        </dl>
      </div>

      {node.id !== ROOT_ID && (
        <div className="flex flex-col gap-2 pt-1">
          {!isFolder && !node.localPath && onOpenReport && (
            <button
              type="button"
              onClick={() => onOpenReport(node.id)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90"
            >
              <BarChart3 className="h-4 w-4" /> Analyser dans le Rapport
            </button>
          )}
          <div className="flex gap-2">
            {!isFolder && node.localPath && (
              <button
                type="button"
                onClick={() => onOpen(node)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <Eye className="h-3.5 w-3.5" /> Ouvrir
              </button>
            )}
            {!isFolder && !node.localPath && onPreview && (
              <button
                type="button"
                onClick={() => onPreview(node.id)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Eye className="h-3.5 w-3.5" /> Aperçu
              </button>
            )}
            {!isFolder && !node.localPath && onAskMoudir && (
              <button
                type="button"
                onClick={() => onAskMoudir(node.name)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" /> Moudir IA
              </button>
            )}
            {isFolder && (
              <button
                type="button"
                onClick={() => onOpen(node)}
                className="flex-1 rounded-lg bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Ouvrir
              </button>
            )}
            <button
              type="button"
              onClick={() => onStar(node.id)}
              title={node.starred ? "Retirer des favoris" : "Ajouter aux favoris"}
              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-yellow-400"
            >
              <Star
                className={`h-4 w-4 ${node.starred ? "fill-yellow-400 text-yellow-400" : ""}`}
              />
            </button>
            {isFolder && (
              <button
                type="button"
                onClick={() => onRename(node)}
                title="Renommer"
                className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
