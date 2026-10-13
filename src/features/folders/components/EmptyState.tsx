"use client";

import { Database, FilePlus2, Folder, FolderPlus, Search, Upload } from "lucide-react";

export interface EmptyStateProps {
  hasDatasets: boolean;
  searching: boolean;
  onImport: () => void;
  onNewFolder: () => void;
}

export function EmptyState({ hasDatasets, searching, onImport, onNewFolder }: EmptyStateProps) {
  if (searching) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground">
        <Search className="size-7 opacity-40" />
        <p className="text-sm font-medium text-foreground">Aucun résultat</p>
        <p className="max-w-xs text-xs">Essayez un autre terme ou retirez un filtre.</p>
      </div>
    );
  }
  if (!hasDatasets) {
    return (
      <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
        <Database className="size-8 opacity-40" />
        <p className="text-sm font-medium text-foreground">Votre catalogue est vide</p>
        <p className="max-w-xs text-xs">
          Importez un fichier pour retrouver et explorer vos données ici.
        </p>
        <button
          type="button"
          onClick={onImport}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Upload className="size-4" /> Importer des données
        </button>
      </div>
    );
  }
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
      <Folder className="size-8 opacity-40" />
      <p className="text-sm font-medium text-foreground">Ce dossier est vide</p>
      <p className="max-w-xs text-xs">
        Créez un sous-dossier ou ajoutez des données pour commencer.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={onNewFolder}
          className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs text-foreground hover:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FolderPlus className="h-3.5 w-3.5" /> Créer un sous-dossier
        </button>
        <button
          type="button"
          onClick={onImport}
          className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs text-foreground hover:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FilePlus2 className="h-3.5 w-3.5" /> Importer des données
        </button>
      </div>
    </div>
  );
}
