"use client";

import { Button } from "@dn/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@dn/ui/empty";
import type { LucideIcon } from "lucide-react";
import { Database, FilePlus2, Folder, FolderPlus, Search, Upload } from "lucide-react";
import type { ReactNode } from "react";

function ScreenEmptyMessage({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <Empty className="min-h-48 rounded-2xl border border-dashed border-border/70 bg-muted/10 p-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon className="size-5 text-muted-foreground" aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {children ? <EmptyContent>{children}</EmptyContent> : null}
    </Empty>
  );
}

export interface EmptyStateProps {
  hasCatalogItems: boolean;
  filtered: boolean;
  isRoot: boolean;
  onImport: () => void;
  onNewFolder: () => void;
}

export function EmptyState({
  hasCatalogItems,
  filtered,
  isRoot,
  onImport,
  onNewFolder,
}: EmptyStateProps) {
  if (filtered) {
    return (
      <ScreenEmptyMessage
        icon={Search}
        title="Aucun résultat"
        description="Essayez un autre terme ou retirez un filtre."
      />
    );
  }

  if (isRoot && !hasCatalogItems) {
    return (
      <ScreenEmptyMessage
        icon={Database}
        title="Votre catalogue est vide"
        description="Importez un fichier pour retrouver et explorer vos données ici."
      >
        <Button onClick={onImport} size="sm" className="gap-2">
          <Upload className="size-4" />
          Importer des données
        </Button>
      </ScreenEmptyMessage>
    );
  }

  return (
    <ScreenEmptyMessage
      icon={Folder}
      title={isRoot ? "Aucun élément à la racine" : "Ce dossier est vide"}
      description="Créez un dossier ou ajoutez des données pour commencer."
    >
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={onNewFolder} variant="secondary" size="sm" className="gap-2 text-xs">
          <FolderPlus className="h-3.5 w-3.5" />
          {isRoot ? "Créer un dossier" : "Créer un sous-dossier"}
        </Button>
        <Button onClick={onImport} variant="secondary" size="sm" className="gap-2 text-xs">
          <FilePlus2 className="h-3.5 w-3.5" />
          Importer des données
        </Button>
      </div>
    </ScreenEmptyMessage>
  );
}
