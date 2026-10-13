"use client";

import {
  ExternalLink,
  FileCode,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  Presentation,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFoldersActions, useFoldersStore } from "@/core/stores/folders-store";
import {
  type DesktopFile,
  useDesktopActions,
  useDesktopFiles,
} from "@/features/desktop/store/desktop-store";
import { formatBytes } from "@/shared/format";

type FileCategory = "all" | "sheets" | "docs" | "slides" | "pdf" | "data";

interface UnifiedItem {
  id: string;
  name: string;
  kind: "folder" | "xlsx" | "csv" | "docx" | "pptx" | "pdf" | "json" | "report" | "unknown";
  size: number;
  date?: string | number;
  source: "desktop" | "catalog" | "folder";
  rawDesktopFile?: DesktopFile;
  exportId?: string;
}

function getItemIcon(kind: UnifiedItem["kind"]) {
  switch (kind) {
    case "folder":
      return <Folder className="size-5 text-amber-500 fill-amber-500/20" />;
    case "xlsx":
    case "csv":
      return <FileSpreadsheet className="size-5 text-emerald-600" />;
    case "docx":
      return <FileText className="size-5 text-blue-600" />;
    case "pptx":
      return <Presentation className="size-5 text-orange-600" />;
    case "pdf":
      return <FileText className="size-5 text-rose-600" />;
    case "json":
      return <FileCode className="size-5 text-purple-600" />;
    default:
      return <FileText className="size-5 text-muted-foreground" />;
  }
}

export default function FileExplorerScreen() {
  const desktopFiles = useDesktopFiles();
  const catalogExports = useFoldersStore((s) => s.catalogExports);
  const folders = useFoldersStore((s) => s.folders);
  const { openApp, recycle } = useDesktopActions();
  const { addFolder } = useFoldersActions();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FileCategory>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");

  // Merge folders, desktop files, and catalog exports into a unified view
  const items = useMemo<UnifiedItem[]>(() => {
    const list: UnifiedItem[] = [];

    // Folders
    for (const folder of folders) {
      list.push({
        id: folder.id,
        name: folder.name || "Nouveau dossier",
        kind: "folder",
        size: 0,
        date: folder.createdAt,
        source: "folder",
      });
    }

    // Desktop Files
    const seenExports = new Set<string>();
    for (const f of desktopFiles) {
      list.push({
        id: f.id,
        name: f.name,
        kind: (f.kind as UnifiedItem["kind"]) || "unknown",
        size: f.size,
        date: f.createdAt,
        source: "desktop",
        rawDesktopFile: f,
        exportId: f.exportId,
      });
      if (f.exportId) seenExports.add(f.exportId);
    }

    // Catalog Exports not yet placed on desktop
    for (const exp of catalogExports) {
      if (!seenExports.has(exp.id)) {
        list.push({
          id: exp.id,
          name: exp.name,
          kind: (exp.kind as UnifiedItem["kind"]) || "unknown",
          size: exp.size,
          date: exp.createdAt,
          source: "catalog",
          exportId: exp.id,
        });
      }
    }

    return list;
  }, [folders, desktopFiles, catalogExports]);

  // Filter items by category and query
  const filtered = useMemo(() => {
    return items.filter((item) => {
      // Category filter
      if (category === "sheets" && item.kind !== "xlsx" && item.kind !== "csv") return false;
      if (category === "docs" && item.kind !== "docx") return false;
      if (category === "slides" && item.kind !== "pptx") return false;
      if (category === "pdf" && item.kind !== "pdf") return false;
      if (
        category === "data" &&
        item.kind !== "json" &&
        item.kind !== "csv" &&
        item.kind !== "report"
      )
        return false;

      // Search query
      if (query.trim()) {
        const q = query.toLowerCase();
        return item.name.toLowerCase().includes(q) || item.kind.toLowerCase().includes(q);
      }
      return true;
    });
  }, [items, category, query]);

  const handleOpen = (item: UnifiedItem) => {
    if (item.kind === "folder") {
      openApp("folders");
      return;
    }
    if (item.kind === "pdf") {
      openApp("pdf-viewer", {
        title: item.name,
        props: {
          fileId: item.rawDesktopFile?.id,
          exportId: item.exportId,
          file: item.rawDesktopFile,
        },
      });
      return;
    }
    if (item.kind === "xlsx" || item.kind === "csv") {
      openApp("document-editor", {
        title: item.name,
        props: {
          fileId: item.rawDesktopFile?.id,
          exportId: item.exportId,
          file: item.rawDesktopFile,
        },
      });
      return;
    }
    if (item.kind === "docx" || item.kind === "pptx") {
      openApp("document-editor", {
        title: item.name,
        props: {
          fileId: item.rawDesktopFile?.id,
          exportId: item.exportId,
          file: item.rawDesktopFile,
        },
      });
      return;
    }
    // Generic viewer
    openApp("document-editor", {
      title: item.name,
      props: {
        fileId: item.rawDesktopFile?.id,
        exportId: item.exportId,
        file: item.rawDesktopFile,
      },
    });
  };

  const handleDelete = (item: UnifiedItem) => {
    if (item.source === "desktop" && item.rawDesktopFile) {
      recycle({
        id: item.id,
        name: item.name,
        kind: "file",
        payload: { file: item.rawDesktopFile },
      });
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground select-none">
      {/* ── Header ── */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
            <FolderOpen className="size-4.5" />
          </span>
          <div>
            <h1 className="text-sm font-semibold leading-tight">Fichiers</h1>
            <p className="text-[11px] text-muted-foreground">
              {items.length} éléments au total · {desktopFiles.length} sur le bureau
            </p>
          </div>
        </div>

        {/* Search & Actions */}
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-40 flex-1 sm:w-64 sm:flex-none">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              aria-label="Rechercher des fichiers"
              placeholder="Rechercher des fichiers…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>

          <Button
            size="sm"
            variant="outline"
            aria-label="Créer un dossier"
            className="h-8 gap-1.5 text-xs"
            onClick={() =>
              addFolder({
                id: crypto.randomUUID(),
                name: "Nouveau dossier",
                parentId: null,
                starred: false,
              })
            }
          >
            <Plus className="size-3.5" />
            <span className="hidden sm:inline">Dossier</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            aria-label="Importer des fichiers"
            className="h-8 gap-1.5 text-xs"
            onClick={() => openApp("upload")}
          >
            <Upload className="size-3.5" />
            <span className="hidden sm:inline">Importer</span>
          </Button>

          {/* Toggle View */}
          <div className="flex items-center rounded-md border border-border bg-background p-0.5">
            <Button
              variant={viewMode === "list" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => setViewMode("list")}
              title="Vue liste"
              aria-label="Afficher en liste"
              aria-pressed={viewMode === "list"}
            >
              <List className="size-3.5" />
            </Button>
            <Button
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => setViewMode("grid")}
              title="Vue grille"
              aria-label="Afficher en grille"
              aria-pressed={viewMode === "grid"}
            >
              <LayoutGrid className="size-3.5" />
            </Button>
          </div>
        </div>
      </header>

      {/* ── Category Filter Bar ── */}
      <div className="flex items-center gap-1.5 border-b border-border/60 bg-muted/20 px-4 py-2 overflow-x-auto text-xs">
        {(
          [
            { id: "all", label: "Tous les fichiers" },
            { id: "sheets", label: "Tableurs & CSV" },
            { id: "docs", label: "Word" },
            { id: "slides", label: "PowerPoint" },
            { id: "pdf", label: "PDF" },
            { id: "data", label: "Données" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategory(tab.id)}
            aria-pressed={category === tab.id}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              category === tab.id
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Content View ── */}
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {filtered.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center text-muted-foreground">
            <FolderOpen className="size-10 stroke-1 text-muted-foreground/40" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {items.length === 0 ? "Aucun fichier dans cet espace" : "Aucun résultat"}
              </p>
              <p className="max-w-sm text-xs leading-relaxed">
                {items.length === 0
                  ? "Importez un fichier pour le retrouver ici, ou créez un dossier pour organiser votre travail."
                  : "Essayez un autre terme ou affichez toutes les catégories."}
              </p>
            </div>
            {items.length === 0 ? (
              <Button size="sm" onClick={() => openApp("upload")}>
                Importer un fichier
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
              >
                Effacer les filtres
              </Button>
            )}
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filtered.map((item) => (
              // biome-ignore lint/a11y/noStaticElementInteractions: double-click shortcut; primary action is inside Ouvrir button
              <div
                key={item.id}
                onDoubleClick={() => handleOpen(item)}
                className="group relative flex flex-col items-center rounded-lg border border-border bg-card p-3 text-center transition-all hover:bg-muted/60 hover:shadow-sm"
              >
                <div className="mb-2 mt-1 flex size-12 items-center justify-center rounded-lg bg-muted/60 group-hover:scale-105 transition-transform">
                  {getItemIcon(item.kind)}
                </div>
                <div
                  className="w-full truncate text-xs font-medium text-foreground"
                  title={item.name}
                >
                  {item.name}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground font-mono">
                  {item.kind === "folder" ? "Dossier" : formatBytes(item.size)}
                </div>
                <div className="mt-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => handleOpen(item)}
                  >
                    Ouvrir
                  </Button>
                  {item.source === "desktop" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDelete(item)}
                      title="Mettre à la corbeille"
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Nom</th>
                  <th className="px-3 py-2 w-28">Type</th>
                  <th className="px-3 py-2 w-24">Taille</th>
                  <th className="px-3 py-2 w-28">Emplacement</th>
                  <th className="px-4 py-2 w-24 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    onDoubleClick={() => handleOpen(item)}
                    className="group transition-colors hover:bg-muted/50 cursor-pointer"
                  >
                    <td className="px-4 py-2.5 flex items-center gap-2.5 font-medium text-foreground">
                      {getItemIcon(item.kind)}
                      <span className="truncate max-w-sm sm:max-w-md">{item.name}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className="font-mono text-[10px] uppercase">
                        {item.kind}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-muted-foreground text-[11px]">
                      {item.kind === "folder" ? "—" : formatBytes(item.size)}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground text-[11px]">
                      {item.source === "desktop"
                        ? "Bureau"
                        : item.source === "folder"
                          ? "Dossiers"
                          : "Catalogue"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                          onClick={() => handleOpen(item)}
                          title="Ouvrir"
                        >
                          <ExternalLink className="size-3" />
                        </Button>
                        {item.source === "desktop" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDelete(item)}
                            title="Supprimer"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
