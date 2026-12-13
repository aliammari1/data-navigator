"use client";

import { cn } from "@dn/ui/utils";
import { Command } from "cmdk";
import Fuse from "fuse.js";
import { ArrowRight, Database, Folders, Palette, Search, Table2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { NavItem } from "../nav/nav-model.js";

/** Dataset row shown in the palette. */
export interface PaletteDataset {
  id: string;
  name: string;
  format: string;
  rowCount: number;
}

/** Folder row shown in the palette. */
export interface PaletteFolder {
  id: string;
  name: string;
}

/**
 * Builds a fuzzy page search over static nav metadata (one Fuse index, built once by the host).
 * An empty query returns every item; the host applies role/permission filtering afterwards.
 */
export function createNavSearch<Item extends NavItem>(
  items: readonly Item[],
): (query: string) => Item[] {
  const fuse = new Fuse([...items], {
    keys: [
      { name: "title", weight: 0.6 },
      { name: "keywords", weight: 0.3 },
      { name: "description", weight: 0.1 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
  });
  return (query) => (query.trim() ? fuse.search(query).map((result) => result.item) : [...items]);
}

/** Host ports for the command palette; the package reads no stores, router or auth state. */
export interface CommandPaletteProps<Item extends NavItem = NavItem> {
  open: boolean;
  onClose(): void;
  /** Returns the visible pages for a query (ranking, role and availability filtering are host policy). Must be referentially stable. */
  searchPages(query: string): Item[];
  datasets: PaletteDataset[];
  folders: PaletteFolder[];
  /** Whether datasets and folders may be listed for the current user. */
  canBrowseCatalog: boolean;
  onNavigate(item: Item): void;
  onSelectDataset(datasetId: string): void;
  onOpenFolder(folderId: string): void;
  onCycleTheme(): void;
}

/**
 * Universal launcher built on `cmdk` with host-ranked pages. Surfaces Pages, Datasets,
 * Folders and Actions in one accessible surface.
 */
export function CommandPalette<Item extends NavItem = NavItem>({
  open,
  onClose,
  searchPages,
  datasets,
  folders,
  canBrowseCatalog,
  onNavigate,
  onSelectDataset,
  onOpenFolder,
  onCycleTheme,
}: CommandPaletteProps<Item>) {
  return (
    <Command.Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      label="Palette de commandes"
      shouldFilter={false}
      overlayClassName="fixed inset-0 z-[var(--z-palette)] bg-black/60 backdrop-blur-sm"
      contentClassName="fixed left-1/2 top-24 z-[var(--z-palette)] w-full max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl"
    >
      <CommandBody
        searchPages={searchPages}
        datasets={datasets}
        folders={folders}
        canBrowseCatalog={canBrowseCatalog}
        navigate={onNavigate}
        selectDataset={onSelectDataset}
        openFolder={onOpenFolder}
        cycleTheme={onCycleTheme}
      />
    </Command.Dialog>
  );
}

function CommandBody<Item extends NavItem>({
  searchPages,
  datasets,
  folders,
  canBrowseCatalog,
  navigate,
  selectDataset,
  openFolder,
  cycleTheme,
}: {
  searchPages: (query: string) => Item[];
  datasets: PaletteDataset[];
  folders: PaletteFolder[];
  canBrowseCatalog: boolean;
  navigate: (item: Item) => void;
  selectDataset: (id: string) => void;
  openFolder: (id: string) => void;
  cycleTheme: () => void;
}) {
  const [query, setQuery] = useState("");
  const pages = useMemo(() => searchPages(query).slice(0, 8), [query, searchPages]);

  const datasetMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? datasets.filter(
          (d) => d.name.toLowerCase().includes(q) || d.format.toLowerCase().includes(q),
        )
      : datasets;
    return canBrowseCatalog ? list.slice(0, 6) : [];
  }, [query, datasets, canBrowseCatalog]);

  const folderMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !canBrowseCatalog) {
      return [];
    }
    return folders.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 6);
  }, [query, folders, canBrowseCatalog]);

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Search className="h-4 w-4 flex-none text-muted-foreground" />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Rechercher des pages, jeux de données, actions…"
          className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        <kbd className="hidden rounded border border-border bg-accent px-1.5 py-0.5 text-[10px] text-muted-foreground sm:flex">
          ÉCHAP
        </kbd>
      </div>

      <Command.List className="max-h-80 overflow-y-auto py-1">
        <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
          Aucun résultat pour &ldquo;{query}&rdquo;
        </Command.Empty>

        {pages.length > 0 && (
          <Command.Group
            heading="Pages"
            className="px-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground/50"
          >
            {pages.map((item) => {
              const Icon = item.icon;
              return (
                <Command.Item
                  key={item.href}
                  value={`page:${item.href}`}
                  keywords={[item.title, item.description, ...(item.keywords ?? [])]}
                  onSelect={() => navigate(item)}
                  className={cn(
                    "group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5",
                    "data-[selected=true]:bg-accent",
                  )}
                >
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-accent group-data-[selected=true]:bg-blue-500/20">
                    <Icon className="h-4 w-4 text-muted-foreground group-data-[selected=true]:text-blue-400" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium text-foreground">{item.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.description}
                    </span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 flex-none text-muted-foreground opacity-0 group-data-[selected=true]:opacity-100" />
                </Command.Item>
              );
            })}
          </Command.Group>
        )}

        {datasetMatches.length > 0 && (
          <Command.Group
            heading="Jeux de données"
            className="px-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground/50"
          >
            {datasetMatches.map((ds) => (
              <Command.Item
                key={ds.id}
                value={`dataset:${ds.id}`}
                keywords={[ds.name, ds.format]}
                onSelect={() => selectDataset(ds.id)}
                className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-accent"
              >
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-accent group-data-[selected=true]:bg-blue-500/20">
                  <Table2 className="h-4 w-4 text-muted-foreground group-data-[selected=true]:text-blue-400" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">
                    {ds.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {ds.format} · {ds.rowCount.toLocaleString()} lignes
                  </span>
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {folderMatches.length > 0 && (
          <Command.Group
            heading="Dossiers"
            className="px-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground/50"
          >
            {folderMatches.map((folder) => (
              <Command.Item
                key={folder.id}
                value={`folder:${folder.id}`}
                keywords={[folder.name]}
                onSelect={() => openFolder(folder.id)}
                className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-accent"
              >
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-accent group-data-[selected=true]:bg-yellow-500/20">
                  <Folders className="h-4 w-4 text-muted-foreground group-data-[selected=true]:text-yellow-400" />
                </span>
                <span className="flex-1 min-w-0 truncate text-sm font-medium text-foreground">
                  {folder.name}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        <Command.Group
          heading="Actions"
          className="px-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground/50"
        >
          <Command.Item
            value="action:cycle-theme"
            keywords={[
              "thème",
              "sombre",
              "clair",
              "apparence",
              "theme",
              "dark",
              "light",
              "appearance",
            ]}
            onSelect={cycleTheme}
            className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-accent"
          >
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-accent group-data-[selected=true]:bg-blue-500/20">
              <Palette className="h-4 w-4 text-muted-foreground group-data-[selected=true]:text-blue-400" />
            </span>
            <span className="text-sm font-medium text-foreground">Changer de thème</span>
          </Command.Item>
        </Command.Group>
      </Command.List>

      <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Database className="h-3 w-3" /> Lanceur
        </span>
        <span>↑↓ pour naviguer</span>
        <span>↵ pour ouvrir</span>
        <span>ÉCHAP pour fermer</span>
      </div>
    </>
  );
}
