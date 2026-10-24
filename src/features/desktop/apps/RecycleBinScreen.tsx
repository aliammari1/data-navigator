"use client";

import {
  AlertTriangle,
  Database,
  FileSpreadsheet,
  FileText,
  FolderClosed,
  Presentation,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { type Dataset, useDataStore } from "@/core/stores/data-store";
import type { CatalogFolder } from "@/core/stores/folders-store";
import { useFoldersActions, useFoldersStore } from "@/core/stores/folders-store";
import { useAppCommands } from "@/features/desktop/core/menu/app-commands";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";
import { formatBytes } from "@/shared/format";

type FilterKind = "all" | "file" | "folder" | "dataset";

/**
 * The Recycle Bin window — lists soft-deleted folders, datasets, and files with
 * Restore, Restore All, Search filtering, and Safe Empty actions. Restoring an item returns it to the workspace.
 */
export default function RecycleBinScreen() {
  const recycleBin = useDesktopStore((s) => s.recycleBin);
  const restoreFromBin = useDesktopStore((s) => s.restoreFromBin);
  const purgeFromBin = useDesktopStore((s) => s.purgeFromBin);
  const emptyBin = useDesktopStore((s) => s.emptyBin);
  const upsertDataset = useDataStore((s) => s.upsertDataset);
  const { addFolder } = useFoldersActions();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKind, setSelectedKind] = useState<FilterKind>("all");
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const handlePurge = (id: string) => {
    const item = recycleBin.find((r) => r.id === id);
    if (item?.kind === "file") {
      const file = item.payload?.file as DesktopFile | undefined;
      if (file?.exportId) {
        useFoldersStore.getState().removeCatalogExport(file.exportId);
      }
    }
    purgeFromBin(id);
  };

  const handleEmpty = () => {
    for (const item of recycleBin) {
      if (item.kind === "file") {
        const file = item.payload?.file as DesktopFile | undefined;
        if (file?.exportId) {
          useFoldersStore.getState().removeCatalogExport(file.exportId);
        }
      }
    }
    emptyBin();
    setConfirmEmpty(false);
  };

  const restore = (id: string) => {
    const item = recycleBin.find((entry) => entry.id === id);
    if (!item) return;
    if (item.kind === "folder") {
      const f = item.payload.folder as CatalogFolder | undefined;
      if (!f?.id) return;
      addFolder({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        starred: f.starred,
        color: f.color,
      });
    } else if (item.kind === "dataset") {
      const dataset = item.payload.dataset as Dataset | undefined;
      if (!dataset?.id || !dataset.tableName || !Array.isArray(dataset.columns)) return;
      upsertDataset(dataset);
    } else if (item.kind === "file") {
      const file = item.payload?.file as DesktopFile | undefined;
      if (!file?.id) return;
    } else {
      return;
    }
    restoreFromBin(id);
  };

  const restoreAll = (itemsToRestore: typeof recycleBin) => {
    for (const item of [...itemsToRestore]) {
      restore(item.id);
    }
  };

  useAppCommands("recycle-bin", {
    empty: () => handleEmpty(),
    "restore-all": () => {
      restoreAll(recycleBin);
    },
  });

  const filteredItems = useMemo(() => {
    return recycleBin.filter((item) => {
      if (selectedKind !== "all" && item.kind !== selectedKind) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.name.toLowerCase().includes(q);
      }
      return true;
    });
  }, [recycleBin, selectedKind, searchQuery]);

  const counts = useMemo(() => {
    let files = 0;
    let folders = 0;
    let datasets = 0;
    for (const item of recycleBin) {
      if (item.kind === "file") files++;
      else if (item.kind === "folder") folders++;
      else if (item.kind === "dataset") datasets++;
    }
    return { all: recycleBin.length, file: files, folder: folders, dataset: datasets };
  }, [recycleBin]);

  const getItemIcon = (item: (typeof recycleBin)[number]) => {
    if (item.kind === "folder") return FolderClosed;
    if (item.kind === "dataset") return Database;
    const file = item.payload?.file as DesktopFile | undefined;
    if (file?.kind === "xlsx" || file?.kind === "csv") return FileSpreadsheet;
    if (file?.kind === "pptx") return Presentation;
    return FileText;
  };

  return (
    <div className="flex h-full flex-col bg-background text-foreground select-none">
      <header className="flex flex-col gap-2.5 border-b border-border/70 bg-card/60 px-5 py-3 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-destructive/10 text-destructive shadow-xs">
              <Trash2 className="size-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">Corbeille</h2>
              <p className="text-[11px] text-muted-foreground">
                {recycleBin.length === 0
                  ? "Aucun élément supprimé"
                  : `${recycleBin.length} élément${recycleBin.length > 1 ? "s" : ""} au total`}
              </p>
            </div>
          </div>

          {recycleBin.length > 0 && !confirmEmpty && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="restore-all-btn"
                onClick={() => restoreAll(filteredItems)}
                className="flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
                title="Restaurer tous les éléments affichés"
              >
                <RotateCcw className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Restaurer tout ({filteredItems.length})</span>
              </button>
              <button
                type="button"
                data-testid="empty-bin-btn"
                onClick={() => setConfirmEmpty(true)}
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive hover:text-white"
              >
                Vider la corbeille
              </button>
            </div>
          )}
        </div>

        {/* Confirmation banner when user clicks empty */}
        {confirmEmpty && (
          <div
            data-testid="empty-bin-confirm-dialog"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs"
          >
            <div className="flex items-center gap-2 font-medium text-destructive dark:text-destructive-foreground">
              <AlertTriangle className="size-4 shrink-0" />
              <span>
                Confirmer la suppression définitive de {recycleBin.length} élément
                {recycleBin.length > 1 ? "s" : ""} ?
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="cancel-empty-bin-btn"
                onClick={() => setConfirmEmpty(false)}
                className="rounded-md border border-border bg-background px-2.5 py-1 font-medium text-foreground hover:bg-muted"
              >
                Annuler
              </button>
              <button
                type="button"
                data-testid="confirm-empty-bin-btn"
                onClick={handleEmpty}
                className="rounded-md bg-destructive px-2.5 py-1 font-semibold text-white shadow-xs hover:bg-destructive/90"
              >
                Confirmer le vidage
              </button>
            </div>
          </div>
        )}

        {/* Search & Category filter tabs */}
        {recycleBin.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="relative flex-1 min-w-44 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                data-testid="recycle-bin-search-input"
                placeholder="Filtrer les éléments..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-border/80 bg-background/60 py-1 pl-8 pr-7 text-xs placeholder:text-muted-foreground focus:border-ring focus:outline-hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-border/70 bg-muted/40 p-0.5 text-xs">
              {(
                [
                  { id: "all", label: "Tous", count: counts.all },
                  { id: "file", label: "Fichiers", count: counts.file },
                  { id: "folder", label: "Dossiers", count: counts.folder },
                  { id: "dataset", label: "Données", count: counts.dataset },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`recycle-filter-${tab.id}`}
                  onClick={() => setSelectedKind(tab.id)}
                  className={`flex items-center gap-1.5 rounded-md px-2 py-0.5 font-medium transition ${
                    selectedKind === tab.id
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1 text-[10px] ${
                      selectedKind === tab.id
                        ? "bg-muted text-foreground"
                        : "bg-muted/60 text-muted-foreground"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-auto p-4">
        {recycleBin.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
            <Trash2 className="size-12 opacity-30" />
            <p className="text-sm font-medium text-foreground">La corbeille est vide</p>
            <p className="max-w-xs text-xs leading-relaxed">
              Les fichiers, dossiers et données supprimés apparaîtront ici. Vous pourrez les
              restaurer ou les supprimer définitivement.
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <Search className="size-8 opacity-30" />
            <p className="text-sm font-medium text-foreground">Aucun élément trouvé</p>
            <p className="text-xs">
              Aucun fichier supprimé ne correspond à votre filtre "{searchQuery}".
            </p>
          </div>
        ) : (
          <ul className="grid gap-2">
            {filteredItems.map((item) => {
              const Icon = getItemIcon(item);
              const filePayload = item.payload?.file as DesktopFile | undefined;
              const kindLabel =
                item.kind === "folder"
                  ? "Dossier"
                  : item.kind === "file"
                    ? "Fichier"
                    : "Jeu de données";
              const fileTypeBadge =
                item.kind === "file" && filePayload?.kind
                  ? filePayload.kind.toUpperCase()
                  : kindLabel;

              return (
                <li
                  key={item.id}
                  data-testid={`recycle-item-${item.id}`}
                  className="group flex items-center gap-3 rounded-xl border border-border/80 bg-card px-3.5 py-3 shadow-xs transition hover:border-border hover:shadow-sm"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-foreground/6 text-foreground/60 group-hover:text-foreground">
                    <Icon className="size-4.5" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-foreground/90">{item.name}</p>
                      <span
                        data-testid={`item-kind-${item.id}`}
                        className="rounded border border-border/70 bg-muted/50 px-1.5 py-0.2 text-[10px] font-semibold text-muted-foreground uppercase"
                      >
                        {fileTypeBadge}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      <span>
                        {kindLabel} · supprimé{" "}
                        {new Date(item.deletedAt).toLocaleDateString("fr-FR")}
                      </span>
                      {item.kind === "file" && filePayload?.size ? (
                        <>
                          <span className="mx-1">·</span>
                          <span>{formatBytes(filePayload.size)}</span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`restore-item-${item.id}`}
                      onClick={() => restore(item.id)}
                      className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground/80 transition hover:bg-foreground/5 hover:text-foreground"
                    >
                      <RotateCcw className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Restaurer</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`purge-item-${item.id}`}
                      onClick={() => handlePurge(item.id)}
                      aria-label={`Supprimer définitivement ${item.name}`}
                      title="Supprimer définitivement"
                      className="grid size-8 place-items-center rounded-lg text-destructive/70 transition hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
