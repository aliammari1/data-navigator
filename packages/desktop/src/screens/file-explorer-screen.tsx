"use client";

import { formatBytes } from "@dn/core";
import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import { Input } from "@dn/ui/input";
import {
  Check,
  Edit2,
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
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useDesktopChrome } from "../chrome-host.js";
import { useDesktopFilesHost } from "../files-host.js";
import type { DesktopFile } from "../store/desktop-store.js";

export function getTagColorClass(tag: string): {
  badge: string;
  text: string;
  bg: string;
  border: string;
  dot: string;
} {
  const t = tag.trim().replace(/^#+/, "").toLowerCase();
  if (t === "urgent" || t === "critique" || t === "important") {
    return {
      badge: "bg-rose-500/10 text-rose-600 border-rose-300 dark:border-rose-800 dark:text-rose-400",
      text: "text-rose-600 dark:text-rose-400",
      bg: "bg-rose-500/10",
      border: "border-rose-300 dark:border-rose-800",
      dot: "bg-rose-500",
    };
  }
  if (t === "finance" || t === "budget" || t === "compta") {
    return {
      badge:
        "bg-emerald-500/10 text-emerald-600 border-emerald-300 dark:border-emerald-800 dark:text-emerald-400",
      text: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10",
      border: "border-emerald-300 dark:border-emerald-800",
      dot: "bg-emerald-500",
    };
  }
  if (t === "télécom" || t === "telecom" || t === "réseau" || t === "reseau") {
    return {
      badge: "bg-blue-500/10 text-blue-600 border-blue-300 dark:border-blue-800 dark:text-blue-400",
      text: "text-blue-600 dark:text-blue-400",
      bg: "bg-blue-500/10",
      border: "border-blue-300 dark:border-blue-800",
      dot: "bg-blue-500",
    };
  }
  if (t === "archive" || t === "vieux" || t === "historique") {
    return {
      badge:
        "bg-slate-500/10 text-slate-600 border-slate-300 dark:border-slate-800 dark:text-slate-400",
      text: "text-slate-600 dark:text-slate-400",
      bg: "bg-slate-500/10",
      border: "border-slate-300 dark:border-slate-800",
      dot: "bg-slate-500",
    };
  }
  if (t === "rapport" || t === "report" || t === "synthèse" || t === "synthese") {
    return {
      badge:
        "bg-amber-500/10 text-amber-600 border-amber-300 dark:border-amber-800 dark:text-amber-400",
      text: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10",
      border: "border-amber-300 dark:border-amber-800",
      dot: "bg-amber-500",
    };
  }
  return {
    badge: "bg-muted text-muted-foreground border-border/70",
    text: "text-muted-foreground",
    bg: "bg-muted",
    border: "border-border/70",
    dot: "bg-muted-foreground",
  };
}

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
  tags?: string[];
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
  const { useDesktopFiles, useDesktopActions } = useDesktopChrome().desktop;
  const { useFolders, useCatalogExports, addFolder } = useDesktopFilesHost();
  const desktopFiles = useDesktopFiles();
  const catalogExports = useCatalogExports();
  const folders = useFolders();
  const { openApp, recycle, addFileTag, removeFileTag, renameTagGlobally, deleteTagGlobally } =
    useDesktopActions();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FileCategory>("all");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [editingTagItemId, setEditingTagItemId] = useState<string | null>(null);
  const [newTagInput, setNewTagInput] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");
  const [showTagsManager, setShowTagsManager] = useState(false);
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [renamedTagValue, setRenamedTagValue] = useState("");
  const [selectedFileForTag, setSelectedFileForTag] = useState<string>("");
  const [tagToAssign, setTagToAssign] = useState("");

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
        tags: f.tags ?? [],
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

  // Collect all available tags across files with default quick tags
  const allAvailableTags = useMemo(() => {
    const defaultTags = ["Archive", "Finance", "Rapport", "Télécom", "Urgent"];
    const tagSet = new Set<string>(defaultTags);
    for (const it of items) {
      if (it.tags) {
        for (const t of it.tags) tagSet.add(t);
      }
    }
    return Array.from(tagSet);
  }, [items]);

  // Filter items by category, selected tag, and query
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

      // Tag filter
      if (selectedTag) {
        if (!item.tags?.some((t) => t.toLowerCase() === selectedTag.toLowerCase())) {
          return false;
        }
      }

      // Search query matches name, kind, or any assigned tag
      if (query.trim()) {
        const q = query.toLowerCase();
        const nameMatch = item.name.toLowerCase().includes(q);
        const kindMatch = item.kind.toLowerCase().includes(q);
        const tagMatch = item.tags?.some((t) => t.toLowerCase().includes(q));
        return nameMatch || kindMatch || !!tagMatch;
      }
      return true;
    });
  }, [items, category, selectedTag, query]);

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

          <Button
            size="sm"
            variant="outline"
            aria-label="Gérer les tags"
            data-testid="open-tags-manager-btn"
            className="h-8 gap-1.5 text-xs"
            onClick={() => {
              if (desktopFiles.length > 0 && !selectedFileForTag) {
                setSelectedFileForTag(desktopFiles[0].id);
              }
              setShowTagsManager(true);
            }}
          >
            <Tag className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden sm:inline">Gérer les tags</span>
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

      {/* ── Tag Filter Bar ── */}
      <div
        className="flex items-center gap-1.5 border-b border-border/40 bg-muted/10 px-4 py-1.5 overflow-x-auto text-xs"
        data-testid="desktop-file-tags-bar"
      >
        <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground mr-1 shrink-0">
          <Tag className="size-3 text-muted-foreground/80" />
          Tags :
        </span>
        <button
          type="button"
          onClick={() => setSelectedTag(null)}
          data-testid="tag-filter-all"
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
            selectedTag === null
              ? "bg-secondary text-secondary-foreground font-semibold shadow-2xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          Tous
        </button>
        {allAvailableTags.map((tag) => {
          const isSelected = selectedTag?.toLowerCase() === tag.toLowerCase();
          const count = items.filter((it) =>
            it.tags?.some((t) => t.toLowerCase() === tag.toLowerCase()),
          ).length;
          const colorStyle = getTagColorClass(tag);
          return (
            <button
              key={tag}
              type="button"
              data-testid={`tag-filter-${tag.toLowerCase()}`}
              onClick={() => setSelectedTag(isSelected ? null : tag)}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors border ${
                isSelected
                  ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                  : `${colorStyle.badge} hover:bg-muted hover:text-foreground`
              }`}
            >
              <span
                className={`size-1.5 rounded-full shrink-0 ${
                  isSelected ? "bg-primary-foreground" : colorStyle.dot
                }`}
              />
              <span>#{tag}</span>
              {count > 0 && <span className="text-[9px] opacity-75">({count})</span>}
            </button>
          );
        })}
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
                data-testid="clear-explorer-filters-btn"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                  setSelectedTag(null);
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
                {item.tags && item.tags.length > 0 && (
                  <div
                    className="mt-1 flex flex-wrap justify-center gap-1"
                    data-testid={`grid-tags-${item.id}`}
                  >
                    {item.tags.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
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
                  <th className="px-3 py-2 w-24">Type</th>
                  <th className="px-3 py-2 w-44">Tags</th>
                  <th className="px-3 py-2 w-24">Taille</th>
                  <th className="px-3 py-2 w-24">Emplacement</th>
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
                    <td className="px-3 py-2.5">
                      <div
                        className="flex flex-wrap items-center gap-1"
                        data-testid={`item-tags-${item.id}`}
                      >
                        {item.tags?.map((t) => {
                          const tagColor = getTagColorClass(t);
                          return (
                            <span
                              key={t}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTag(t);
                              }}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors cursor-pointer ${tagColor.badge}`}
                            >
                              <span className={`size-1.5 rounded-full shrink-0 ${tagColor.dot}`} />#
                              {t}
                              {item.source === "desktop" && item.rawDesktopFile && (
                                <button
                                  type="button"
                                  aria-label={`Supprimer le tag ${t}`}
                                  data-testid={`remove-tag-${t}-${item.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeFileTag(item.id, t);
                                  }}
                                  className="hover:text-destructive ml-0.5 font-bold"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          );
                        })}
                        {item.source === "desktop" && item.rawDesktopFile && (
                          <button
                            type="button"
                            data-testid={`add-tag-btn-${item.id}`}
                            aria-label="Ajouter un tag"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTagItemId(editingTagItemId === item.id ? null : item.id);
                            }}
                            className="inline-flex items-center justify-center size-4 rounded border border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted text-[10px]"
                            title="Ajouter un tag"
                          >
                            +
                          </button>
                        )}
                      </div>
                      {editingTagItemId === item.id && item.rawDesktopFile && (
                        <div
                          className="flex items-center gap-1 mt-1.5"
                          data-testid={`tag-input-box-${item.id}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Input
                            type="text"
                            placeholder="Tag..."
                            value={newTagInput}
                            data-testid={`tag-input-${item.id}`}
                            onChange={(e) => setNewTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                if (newTagInput.trim()) {
                                  addFileTag(item.id, newTagInput.trim());
                                  setNewTagInput("");
                                  setEditingTagItemId(null);
                                }
                              } else if (e.key === "Escape") {
                                setEditingTagItemId(null);
                              }
                            }}
                            className="h-6 w-24 text-[11px] px-1.5"
                            autoFocus
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            data-testid={`confirm-tag-btn-${item.id}`}
                            className="h-6 px-1.5 text-[10px]"
                            onClick={() => {
                              if (newTagInput.trim()) {
                                addFileTag(item.id, newTagInput.trim());
                                setNewTagInput("");
                                setEditingTagItemId(null);
                              }
                            }}
                          >
                            OK
                          </Button>
                        </div>
                      )}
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

      {/* ── Tags Manager Modal ── */}
      {showTagsManager && (
        <div
          data-testid="tags-manager-modal"
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-background p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Tag className="size-4.5 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-semibold">Gestionnaire Global de Tags</h2>
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                data-testid="close-tags-manager-btn"
                onClick={() => {
                  setShowTagsManager(false);
                  setEditingTag(null);
                }}
              >
                <X className="size-4" />
              </Button>
            </div>

            {/* Quick preset tag shortcuts */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                Tags recommandés :
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { name: "Urgent", label: "#Urgent" },
                  { name: "Finance", label: "#Finance" },
                  { name: "Télécom", label: "#Télécom" },
                  { name: "Archive", label: "#Archive" },
                  { name: "Rapport", label: "#Rapport" },
                ].map((preset) => {
                  const style = getTagColorClass(preset.name);
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      data-testid={`quick-add-preset-${preset.name.toLowerCase()}`}
                      onClick={() => {
                        if (selectedFileForTag) {
                          addFileTag(selectedFileForTag, preset.name);
                        } else if (desktopFiles[0]) {
                          addFileTag(desktopFiles[0].id, preset.name);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border ${style.badge}`}
                    >
                      <span className={`size-2 rounded-full ${style.dot}`} />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Assign tag to file section */}
            <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                Attribuer un tag à un fichier :
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  data-testid="tag-manager-file-select"
                  value={selectedFileForTag}
                  onChange={(e) => setSelectedFileForTag(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs outline-none truncate"
                >
                  {desktopFiles.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <Input
                    data-testid="tag-manager-new-tag-input"
                    value={tagToAssign}
                    onChange={(e) => setTagToAssign(e.target.value)}
                    placeholder="Nom du tag (ex: Finance)"
                    className="h-8 text-xs bg-background"
                  />
                  <Button
                    size="sm"
                    data-testid="tag-manager-add-tag-btn"
                    className="h-8 px-3 text-xs shrink-0"
                    disabled={!tagToAssign.trim() || !selectedFileForTag}
                    onClick={() => {
                      if (selectedFileForTag && tagToAssign.trim()) {
                        addFileTag(selectedFileForTag, tagToAssign.trim());
                        setTagToAssign("");
                      }
                    }}
                  >
                    Ajouter
                  </Button>
                </div>
              </div>
            </div>

            {/* Global tags list with Rename & Delete */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                  Tous les tags enregistrés ({allAvailableTags.length}) :
                </span>
              </div>
              <div
                data-testid="global-tags-list"
                className="max-h-48 overflow-y-auto space-y-1.5 rounded-lg border border-border/60 p-2 bg-background"
              >
                {allAvailableTags.map((tag) => {
                  const style = getTagColorClass(tag);
                  const count = desktopFiles.filter((f) =>
                    f.tags?.some((t) => t.toLowerCase() === tag.toLowerCase()),
                  ).length;
                  const isEditing = editingTag?.toLowerCase() === tag.toLowerCase();

                  return (
                    <div
                      key={tag}
                      data-testid={`global-tag-row-${tag.toLowerCase()}`}
                      className="flex items-center justify-between rounded-md border border-border/40 bg-muted/30 px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 flex-1 mr-2 truncate">
                        <span className={`size-2.5 rounded-full shrink-0 ${style.dot}`} />
                        {isEditing ? (
                          <div className="flex items-center gap-1 flex-1">
                            <Input
                              data-testid={`rename-tag-input-${tag.toLowerCase()}`}
                              value={renamedTagValue}
                              onChange={(e) => setRenamedTagValue(e.target.value)}
                              className="h-6 text-xs px-1.5"
                              autoFocus
                            />
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-6 text-emerald-600"
                              data-testid={`save-rename-tag-btn-${tag.toLowerCase()}`}
                              onClick={() => {
                                if (renamedTagValue.trim()) {
                                  renameTagGlobally(tag, renamedTagValue.trim());
                                  setEditingTag(null);
                                }
                              }}
                            >
                              <Check className="size-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-6 text-muted-foreground"
                              onClick={() => setEditingTag(null)}
                            >
                              <X className="size-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <span className="font-medium text-foreground truncate">#{tag}</span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              ({count} fichier{count > 1 ? "s" : ""})
                            </span>
                          </>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-6 text-muted-foreground hover:text-foreground"
                            data-testid={`rename-tag-btn-${tag.toLowerCase()}`}
                            onClick={() => {
                              setEditingTag(tag);
                              setRenamedTagValue(tag);
                            }}
                            title="Renommer ce tag"
                          >
                            <Edit2 className="size-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-6 text-muted-foreground hover:text-destructive"
                            data-testid={`delete-tag-btn-${tag.toLowerCase()}`}
                            onClick={() => deleteTagGlobally(tag)}
                            title="Supprimer ce tag de tous les fichiers"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
