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
      <div className="flex h-48 flex-col items-center justify-center gap-2 text-muted-foreground">
        <Search className="h-9 w-9 opacity-20" />
        <p className="text-sm">Aucun résultat pour cette recherche.</p>
      </div>
    );
  }
  if (!hasDatasets) {
    return (
      <div className="flex h-56 flex-col items-center justify-center gap-3 text-muted-foreground">
        <Database className="h-10 w-10 opacity-20" />
        <p className="text-sm">Aucun jeu de données pour l'instant.</p>
        <button
          type="button"
          onClick={onImport}
          className="flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs text-primary-foreground hover:bg-primary/90"
        >
          <Upload className="h-3.5 w-3.5" /> Importer un jeu de données
        </button>
      </div>
    );
  }
  return (
    <div className="flex h-48 flex-col items-center justify-center gap-3 text-muted-foreground">
      <Folder className="h-10 w-10 opacity-20" />
      <p className="text-sm">Ce dossier est vide.</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onNewFolder}
          className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs hover:bg-accent/80"
        >
          <FolderPlus className="h-3.5 w-3.5" /> Sous-dossier
        </button>
        <button
          type="button"
          onClick={onImport}
          className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs hover:bg-accent/80"
        >
          <FilePlus2 className="h-3.5 w-3.5" /> Ajouter des données
        </button>
      </div>
    </div>
  );
}
