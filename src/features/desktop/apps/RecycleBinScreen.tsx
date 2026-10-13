"use client";

import { Database, FileText, FolderClosed, RotateCcw, Trash2 } from "lucide-react";
import { type Dataset, useDataStore } from "@/core/stores/data-store";
import type { CatalogFolder } from "@/core/stores/folders-store";
import { useFoldersActions, useFoldersStore } from "@/core/stores/folders-store";
import { useAppCommands } from "@/features/desktop/core/menu/app-commands";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";

/**
 * The Recycle Bin window — lists soft-deleted folders, datasets, and files with
 * Restore and Empty actions. Restoring an item returns it to the workspace.
 */
export default function RecycleBinScreen() {
  const recycleBin = useDesktopStore((s) => s.recycleBin);
  const restoreFromBin = useDesktopStore((s) => s.restoreFromBin);
  const purgeFromBin = useDesktopStore((s) => s.purgeFromBin);
  const emptyBin = useDesktopStore((s) => s.emptyBin);
  const upsertDataset = useDataStore((s) => s.upsertDataset);
  const { addFolder } = useFoldersActions();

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

  useAppCommands("recycle-bin", {
    empty: () => handleEmpty(),
    "restore-all": () => {
      for (const item of [...recycleBin]) restore(item.id);
    },
  });

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="flex items-center gap-3 border-b border-border px-5 py-3.5">
        <span className="grid size-9 place-items-center rounded-xl bg-foreground/8 text-foreground/60">
          <Trash2 className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-foreground/85">Corbeille</h2>
          <p className="text-[11px] text-muted-foreground">
            {recycleBin.length === 0
              ? "Aucun élément"
              : `${recycleBin.length} élément${recycleBin.length > 1 ? "s" : ""}`}
          </p>
        </div>
        {recycleBin.length > 0 && (
          <button
            type="button"
            onClick={handleEmpty}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-[#d13438] transition hover:bg-[#d13438]/10"
          >
            Vider la corbeille
          </button>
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
        ) : (
          <ul className="grid gap-2">
            {recycleBin.map((item) => {
              const Icon =
                item.kind === "folder" ? FolderClosed : item.kind === "file" ? FileText : Database;
              const kindLabel =
                item.kind === "folder"
                  ? "Dossier"
                  : item.kind === "file"
                    ? "Fichier"
                    : "Jeu de données";
              return (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3 shadow-sm"
                >
                  <span className="grid size-9 place-items-center rounded-lg bg-foreground/6 text-foreground/55">
                    <Icon className="size-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground/85">{item.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {kindLabel} · supprimé {new Date(item.deletedAt).toLocaleDateString("fr-FR")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => restore(item.id)}
                    className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground/75 transition hover:bg-foreground/5"
                  >
                    <RotateCcw className="size-3.5" /> Restaurer
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePurge(item.id)}
                    aria-label={`Supprimer définitivement ${item.name}`}
                    className="grid size-8 place-items-center rounded-lg text-[#d13438] transition hover:bg-[#d13438]/10"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
