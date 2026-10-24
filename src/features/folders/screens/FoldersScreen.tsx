"use client";

/**
 * FoldersScreen — an advanced, File-Explorer-style catalog for datasets.
 *
 * Layout (Windows-Explorer inspired, app-token themed):
 *   [ overview strip ........................................ ]
 *   [ toolbar: breadcrumbs · search · sort · view toggle .... ]
 *   [ folder tree | content (folders + datasets) | details   ]
 *
 * Everything persists through the real Zustand stores:
 *   - folders-store: folders[], datasetFolderMap, starredDatasets + CRUD/move
 *   - data-store:    datasets[], setActiveDataset, removeDataset
 *
 * Interactions:
 *   - Click selects, double-click opens (folder → navigate, dataset → preview).
 *   - Full folder CRUD: New (in current folder), inline Rename, Delete (confirm),
 *     Set color, Star.
 *   - HTML5 drag-and-drop: drag a dataset onto a folder → moveDataset; drag a
 *     folder onto another → moveFolder (cycle-guarded).
 *   - Right-click / kebab → context menu with dataset/folder actions, including
 *     "Aperçu", "Open report", "Move to folder…", "Star", "Remove".
 *   - Opening apps uses the desktop `desktop:open-app` CustomEvent contract.
 *
 * The optional `initialFolderId` prop lets the desktop open the catalog directly
 * inside a folder (e.g. from a "reveal in catalog" action). Omitted/null = root.
 */

import {
  BarChart3,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  Folder,
  FolderPlus,
  Grid3x3,
  HardDrive,
  List,
  Palette,
  Pencil,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { WINDOW_DROP_EVENT, type WindowDropDetail } from "@/features/desktop/core/dnd";
import { useAppCommands } from "@/features/desktop/core/menu/app-commands";
import { useWindowId } from "@/features/desktop/core/menu/window-context";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";
import { deleteLocalFile } from "@/platform/electron/electron-fs";
import { BulkActionBar } from "../components/BulkActionBar";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";
import { DatasetPreview } from "../components/DatasetPreview";
import { DateOrganizeModal } from "../components/DateOrganizeModal";
import { DetailsPanel } from "../components/DetailsPanel";
import { EmptyState } from "../components/EmptyState";
import { ExplorerView } from "../components/ExplorerView";
import { FilterChips } from "../components/FilterChips";
import {
  BulkRemoveConfirmModal,
  DeleteConfirmModal,
  NewFolderModal,
  RenameModal,
} from "../components/FolderModals";
import { FolderTree } from "../components/FolderTree";
import { useAutoOrganize } from "../hooks/use-auto-organize";
import { useFolderIndex } from "../hooks/use-folder-index";
import { useFolderNodes } from "../hooks/use-folder-nodes";
import { useFolderSearch } from "../hooks/use-folder-search";
import { type CatalogFilter, filterFileNodes, matchesFilter } from "../lib/catalog-filters";
import { getUniqueFolderName } from "../lib/folder-naming";
import {
  breadcrumbPath,
  computeFolderSizes,
  flattenVisible,
  wouldCreateCycle,
} from "../lib/folder-tree";
import { FOLDER_COLORS, formatBytes } from "../lib/format";
import {
  askMoudirAbout,
  askMoudirAboutDatasets,
  getCatalogExportDestination,
  getDesktopFileApp,
  getDesktopFileRoute,
  openDesktopApp,
} from "../lib/open-app";
import type { FSNode, SortKey } from "../types";

const ROOT_ID = "root";

interface FoldersScreenProps {
  /** Open directly inside this folder id (desktop "reveal in catalog"). */
  initialFolderId?: string | null;
}

interface MenuState {
  node: FSNode;
  x: number;
  y: number;
}

export default function FoldersScreen({ initialFolderId = null }: FoldersScreenProps = {}) {
  const router = useRouter();

  // ── Stores (narrow selectors) ──────────────────────────────────────────────
  const datasets = useDataStore((s) => s.datasets);
  const removeDataset = useDataStore((s) => s.removeDataset);
  const setActiveDataset = useDataStore((s) => s.setActiveDataset);

  const catalogFolders = useFoldersStore((s) => s.folders);
  const datasetFolderMap = useFoldersStore((s) => s.datasetFolderMap);
  const storeAddFolder = useFoldersStore((s) => s.addFolder);
  const storeRemoveFolder = useFoldersStore((s) => s.removeFolder);
  const storeRenameFolder = useFoldersStore((s) => s.renameFolder);
  const storeStarFolder = useFoldersStore((s) => s.starFolder);
  const storeMoveFolder = useFoldersStore((s) => s.moveFolder);
  const storeMoveDataset = useFoldersStore((s) => s.moveDataset);
  const removeDatasetFromMap = useFoldersStore((s) => s.removeDatasetFromMap);
  const storeStarDataset = useFoldersStore((s) => s.starDataset);
  const storeRemoveCatalogExport = useFoldersStore((s) => s.removeCatalogExport);
  const catalogExports = useFoldersStore((s) => s.catalogExports);

  // ── Catalog → nodes + index ────────────────────────────────────────────────
  const nodes = useFolderNodes();
  const index = useFolderIndex(nodes);

  // ── UI state ────────────────────────────────────────────────────────────────
  const [expanded, setExpanded] = useState<Set<string>>(new Set([ROOT_ID]));
  const [currentFolderId, setCurrentFolderId] = useState<string>(initialFolderId ?? ROOT_ID);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [layout, setLayout] = useState<"grid" | "list">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("name");
  const [sortAsc, setSortAsc] = useState(true);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);

  const [showNewFolder, setShowNewFolder] = useState(false);
  const [showDateOrganize, setShowDateOrganize] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<FSNode | null>(null);
  const [confirmBulkRemove, setConfirmBulkRemove] = useState<FSNode[] | null>(null);

  // Catalogue additions: smart filter, bulk selection, dataset preview modal.
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewId, setPreviewId] = useState<string | null>(null);

  const organizer = useAutoOrganize();
  const searchMatchIds = useFolderSearch(nodes, searchQuery);
  const windowId = useWindowId();

  // Cross-window drag-and-drop: dropping datasets or files onto Folders catalog
  useEffect(() => {
    const handleWindowDrop = (e: Event) => {
      const detail = (e as CustomEvent<WindowDropDetail>).detail;
      if (!detail) return;
      if (
        (detail.windowId && windowId && detail.windowId === windowId) ||
        (detail.appId && detail.appId === "folders") ||
        (!detail.windowId && !detail.appId)
      ) {
        if (detail.payload?.kind === "dataset") {
          const dsId = detail.payload.id;
          const dsName = detail.payload.label || dsId;
          storeMoveDataset(dsId, currentFolderId);
          toast.success(`Jeu de données « ${dsName} » déplacé dans le dossier`);
        } else if (detail.payload?.kind === "file") {
          const fileName = detail.payload.label || "Fichier";
          const file = useDesktopStore
            .getState()
            .desktopFiles.find((item) => item.id === detail.payload?.id);
          toast.info(`Fichier « ${fileName} »`, {
            action: {
              label: "Ouvrir",
              onClick: () => {
                if (
                  file &&
                  !openDesktopApp(getDesktopFileApp(file.kind), { fileId: file.id, file })
                ) {
                  router.push(getDesktopFileRoute(file.id));
                }
              },
            },
          });
        }
      }
    };

    window.addEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
    return () => window.removeEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
  }, [windowId, currentFolderId, storeMoveDataset, router]);

  // ── Apply initialFolderId once it resolves in the index ────────────────────
  const appliedInitial = useRef(false);
  useEffect(() => {
    if (appliedInitial.current) return;
    if (!initialFolderId) {
      appliedInitial.current = true;
      return;
    }
    const node = index.byId.get(initialFolderId);
    if (node) {
      if (node.type === "folder") {
        setCurrentFolderId(initialFolderId);
        setSelectedId(initialFolderId);
      } else {
        setCurrentFolderId(node.parentId ?? ROOT_ID);
        setSelectedId(node.id);
      }
      // Expand the ancestor chain so the tree reveals it.
      setExpanded((prev) => {
        const next = new Set(prev);
        let cur: string | null = initialFolderId;
        const seen = new Set<string>();
        while (cur && !seen.has(cur)) {
          seen.add(cur);
          next.add(cur);
          cur = index.byId.get(cur)?.parentId ?? null;
        }
        next.add(ROOT_ID);
        return next;
      });
      appliedInitial.current = true;
    }
  }, [initialFolderId, index]);

  // rAF-throttled drag-over to avoid a re-render storm.
  const dragOverPending = useRef<string | null>(null);
  const dragOverRaf = useRef(0);
  const scheduleDragOver = useCallback((id: string | null) => {
    dragOverPending.current = id;
    if (dragOverRaf.current) return;
    dragOverRaf.current = requestAnimationFrame(() => {
      dragOverRaf.current = 0;
      setDragOver(dragOverPending.current);
    });
  }, []);
  useEffect(
    () => () => {
      if (dragOverRaf.current) cancelAnimationFrame(dragOverRaf.current);
    },
    [],
  );

  // ── Derived data ────────────────────────────────────────────────────────────
  const fileNodes = useMemo(() => nodes.filter((n) => n.type !== "folder"), [nodes]);
  const starredNodes = useMemo(() => nodes.filter((n) => n.starred), [nodes]);
  const folderNodes = useMemo(
    () => nodes.filter((n) => n.type === "folder" && n.id !== ROOT_ID),
    [nodes],
  );
  const totalSize = useMemo(() => fileNodes.reduce((s, n) => s + n.size, 0), [fileNodes]);
  const totalRows = useMemo(
    () => fileNodes.reduce((s, n) => s + (n.rowCount ?? 0), 0),
    [fileNodes],
  );

  const childCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const [parentId, children] of index.childrenOf.entries()) {
      if (parentId != null) m.set(parentId, children.length);
    }
    return m;
  }, [index]);

  const folderSizes = useMemo(() => computeFolderSizes(index, ROOT_ID), [index]);

  const treeRows = useMemo(
    () => flattenVisible(index, [ROOT_ID], expanded, true),
    [index, expanded],
  );

  const currentFolder = useMemo(() => {
    const node = index.byId.get(currentFolderId);
    if (node?.type === "folder") return node;
    return index.byId.get(ROOT_ID);
  }, [index, currentFolderId]);

  const breadcrumb = useMemo(() => {
    if (activeFilter === "starred") {
      return [
        { id: ROOT_ID, name: "Tous les fichiers" },
        { id: "filter-starred", name: "Favoris" },
      ];
    }
    if (activeFilter === "recent") {
      return [
        { id: ROOT_ID, name: "Tous les fichiers" },
        { id: "filter-recent", name: "Récents" },
      ];
    }
    return breadcrumbPath(index, currentFolder?.id ?? ROOT_ID);
  }, [index, currentFolder, activeFilter]);

  const currentChildren = useMemo(() => {
    const parentId = currentFolder?.id ?? ROOT_ID;
    return index.childrenOf.get(parentId) ?? [];
  }, [index, currentFolder]);

  const inspectedNode = useMemo(() => {
    if (selectedId) {
      const node = index.byId.get(selectedId);
      if (node) return node;
    }
    return currentFolder;
  }, [index, selectedId, currentFolder]);

  const filterCtx = useMemo(
    () => ({
      isUnclassified: (id: string) => !datasetFolderMap[id],
      now: Date.now(),
    }),
    [datasetFolderMap],
  );

  const filteredChildren = useMemo(() => {
    let list: FSNode[];
    if (activeFilter === "all") {
      list = currentChildren;
    } else if (activeFilter === "starred") {
      list = fileNodes.filter((n) => n.starred);
    } else {
      list = filterFileNodes(fileNodes, activeFilter, filterCtx);
    }
    if (searchMatchIds) list = list.filter((n) => searchMatchIds.has(n.id));
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (a.type === "folder" && b.type !== "folder") return -1;
      if (a.type !== "folder" && b.type === "folder") return 1;
      let va: number | string = 0;
      let vb: number | string = 0;
      if (sortBy === "name") {
        va = a.name.toLowerCase();
        vb = b.name.toLowerCase();
      } else if (sortBy === "size") {
        va = a.size;
        vb = b.size;
      } else if (sortBy === "updated") {
        va = a.updatedAt.getTime();
        vb = b.updatedAt.getTime();
      } else if (sortBy === "quality") {
        va = a.quality ?? 0;
        vb = b.quality ?? 0;
      }
      if (typeof va === "string")
        return sortAsc ? va.localeCompare(String(vb)) : String(vb).localeCompare(va);
      return sortAsc ? (va as number) - (vb as number) : (vb as number) - (va as number);
    });
    return sorted;
  }, [currentChildren, fileNodes, activeFilter, filterCtx, searchMatchIds, sortBy, sortAsc]);

  // Catalogue additions — derived data.
  const filterCounts = useMemo(() => {
    const counts: Partial<Record<CatalogFilter, number>> = {};
    for (const f of [
      "csv",
      "parquet",
      "unclassified",
      "low-quality",
      "recent",
      "starred",
    ] as const) {
      counts[f] = fileNodes.filter((n) => matchesFilter(n, f, filterCtx)).length;
    }
    return counts;
  }, [fileNodes, filterCtx]);

  const previewDataset = useMemo(
    () => (previewId ? (datasets.find((d) => d.id === previewId) ?? null) : null),
    [previewId, datasets],
  );

  const bulkFolders = useMemo(
    () => folderNodes.map((f) => ({ id: f.id, name: f.name })),
    [folderNodes],
  );
  const selectedDocumentCount = useMemo(
    () => Array.from(selectedIds).filter((id) => Boolean(index.byId.get(id)?.localPath)).length,
    [selectedIds, index],
  );

  // ── Handlers: navigation / selection ───────────────────────────────────────
  const toggleExpand = useCallback((id: string) => {
    setExpanded((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });
  }, []);

  const handleSelectTreeFolder = useCallback((id: string) => {
    setCurrentFolderId(id);
    setSelectedId(id);
  }, []);

  const handleSelectNode = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const navigateInto = useCallback(
    (node: FSNode) => {
      if (node.type === "folder") {
        setCurrentFolderId(node.id);
        setSelectedId(node.id);
        setExpanded((prev) => new Set(prev).add(node.id));
      } else if (node.localPath) {
        const destination = getCatalogExportDestination(node.type, node.id);
        if (!openDesktopApp(destination.appId, { exportId: node.id }))
          router.push(destination.route);
      } else {
        setPreviewId(node.id);
      }
    },
    [router],
  );

  const handleOpenReport = useCallback(
    (datasetId: string) => {
      setActiveDataset(datasetId);
      const claimed = openDesktopApp("telecom", { datasetId });
      if (!claimed) {
        router.push("/dashboard/telecom-report/overview");
      }
    },
    [setActiveDataset, router],
  );

  // ── Handlers: store mutations ──────────────────────────────────────────────
  const handleStar = useCallback(
    (id: string) => {
      const node = index.byId.get(id);
      if (!node) return;
      if (node.type === "folder" && id !== ROOT_ID) storeStarFolder(id);
      else if (node.type !== "folder") storeStarDataset(id);
    },
    [index, storeStarFolder, storeStarDataset],
  );

  const handleCreateFolder = useCallback(() => {
    const rawName = newFolderName.trim();
    if (!rawName) return;
    const parentId = currentFolder?.id && currentFolder.id !== ROOT_ID ? currentFolder.id : null;
    const siblingNames = catalogFolders
      .filter((f) => (f.parentId ?? null) === parentId)
      .map((f) => f.name);
    const uniqueName = getUniqueFolderName(rawName, siblingNames);
    storeAddFolder({
      id: `folder-${Date.now()}-${crypto.randomUUID()}`,
      name: uniqueName,
      parentId,
      starred: false,
      color: "#1E40AF",
    });
    if (currentFolder?.id) {
      setExpanded((prev) => new Set(prev).add(currentFolder.id));
    }
    setNewFolderName("");
    setShowNewFolder(false);
  }, [newFolderName, currentFolder, catalogFolders, storeAddFolder]);

  const duplicateFolder = useCallback(
    (node: FSNode) => {
      if (node.id === ROOT_ID || node.type !== "folder") return;
      const parentId = node.parentId === ROOT_ID ? null : node.parentId;
      const siblingNames = catalogFolders
        .filter((f) => (f.parentId ?? null) === parentId)
        .map((f) => f.name);
      const uniqueName = getUniqueFolderName(node.name, siblingNames);
      storeAddFolder({
        id: `folder-${Date.now()}-${crypto.randomUUID()}`,
        name: uniqueName,
        parentId,
        starred: node.starred,
        color: node.color ?? "#1E40AF",
      });
      toast.success(`Dossier « ${uniqueName} » créé`);
    },
    [catalogFolders, storeAddFolder],
  );

  const beginRename = useCallback((node: FSNode) => {
    setRenamingId(node.id);
    setRenameValue(node.name);
  }, []);

  const commitRename = useCallback(() => {
    if (renamingId && renameValue.trim()) {
      storeRenameFolder(renamingId, renameValue.trim());
    }
    setRenamingId(null);
    setRenameValue("");
  }, [renamingId, renameValue, storeRenameFolder]);

  // folders-store has no setColor, so update colour directly through the store's
  // raw setter (moveFolder/rename only touch their fields). We patch via a
  // dedicated zustand setState call to keep persistence intact.
  const setFolderColorById = useCallback((id: string, color: string) => {
    useFoldersStore.setState((s) => ({
      folders: s.folders.map((f) => (f.id === id ? { ...f, color } : f)),
    }));
  }, []);

  const deleteCatalogDocument = useCallback(
    async (id: string, path: string) => {
      const deleted = await deleteLocalFile(path);
      if (!deleted) throw new Error("Impossible de supprimer la copie du document");
      storeRemoveCatalogExport(id);
      removeDatasetFromMap(id);
      const sourcePath = catalogExports.find((item) => item.id === id)?.sourcePath;
      if (sourcePath) {
        try {
          const removedSource = await deleteLocalFile(sourcePath);
          if (!removedSource) {
            toast.error("La source modifiable du document n’a pas pu être supprimée");
          }
        } catch {
          toast.error("La source modifiable du document n’a pas pu être supprimée");
        }
      }
    },
    [catalogExports, storeRemoveCatalogExport, removeDatasetFromMap],
  );

  const performDelete = useCallback(
    (node: FSNode) => {
      if (node.id === ROOT_ID) return;
      if (node.type === "folder") {
        storeRemoveFolder(node.id);
      } else if (node.localPath) {
        void deleteCatalogDocument(node.id, node.localPath).catch((error: unknown) => {
          toast.error(error instanceof Error ? error.message : "Impossible de retirer le document");
        });
      } else {
        removeDataset(node.id);
        removeDatasetFromMap(node.id);
      }
      if (currentFolderId === node.id) {
        setCurrentFolderId(node.parentId ?? ROOT_ID);
      }
      if (selectedId === node.id) {
        setSelectedId(null);
      }
    },
    [
      storeRemoveFolder,
      deleteCatalogDocument,
      removeDataset,
      removeDatasetFromMap,
      currentFolderId,
      selectedId,
    ],
  );

  // ── Bulk selection + preview + quick actions ───────────────────────────────
  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const bulkMove = useCallback(
    (folderId: string | null) => {
      for (const id of selectedIds) storeMoveDataset(id, folderId);
      clearSelection();
    },
    [selectedIds, storeMoveDataset, clearSelection],
  );

  const bulkStar = useCallback(() => {
    for (const id of selectedIds) storeStarDataset(id);
    clearSelection();
  }, [selectedIds, storeStarDataset, clearSelection]);

  const bulkRemove = useCallback(() => {
    setConfirmBulkRemove(
      Array.from(selectedIds)
        .map((id) => index.byId.get(id))
        .filter((node): node is FSNode => Boolean(node && node.type !== "folder")),
    );
  }, [selectedIds, index]);

  const confirmBulkRemoval = useCallback(() => {
    for (const node of confirmBulkRemove ?? []) {
      if (node.localPath) {
        void deleteCatalogDocument(node.id, node.localPath).catch((error: unknown) => {
          toast.error(error instanceof Error ? error.message : "Impossible de retirer le document");
        });
      } else {
        removeDataset(node.id);
        removeDatasetFromMap(node.id);
      }
    }
    setConfirmBulkRemove(null);
    clearSelection();
  }, [
    confirmBulkRemove,
    deleteCatalogDocument,
    removeDataset,
    removeDatasetFromMap,
    clearSelection,
  ]);

  const closePreview = useCallback(() => setPreviewId(null), []);

  /** Switch the smart filter; cross-view selections would be confusing, so clear them. */
  const changeFilter = useCallback((filter: CatalogFilter) => {
    setActiveFilter(filter);
    setSelectedIds(new Set());
  }, []);

  // ── Drag and drop ──────────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (targetId: string) => {
      const dragId = dragging;
      setDragging(null);
      setDragOver(null);
      if (!dragId || dragId === targetId) return;
      const targetNode = index.byId.get(targetId);
      if (targetNode?.type !== "folder") return;
      const dragNode = index.byId.get(dragId);
      if (!dragNode) return;
      const newParent = targetId === ROOT_ID ? null : targetId;
      if (dragNode.type === "folder") {
        if (wouldCreateCycle(index, dragId, newParent)) return;
        storeMoveFolder(dragId, newParent);
      } else {
        storeMoveDataset(dragId, newParent);
      }
    },
    [dragging, index, storeMoveFolder, storeMoveDataset],
  );

  // ── Context menu builders ──────────────────────────────────────────────────
  const moveSubmenu = useCallback(
    (node: FSNode): MenuItem[] => {
      const targets: MenuItem[] = [
        {
          id: "move-root",
          label: "Tous les fichiers (racine)",
          icon: HardDrive,
          onSelect: () =>
            node.type === "folder"
              ? !wouldCreateCycle(index, node.id, null) && storeMoveFolder(node.id, null)
              : storeMoveDataset(node.id, null),
        },
        ...folderNodes
          .filter((f) => f.id !== node.id)
          .filter((f) => node.type !== "folder" || !wouldCreateCycle(index, node.id, f.id))
          .map((f) => ({
            id: `move-${f.id}`,
            label: f.name,
            icon: Folder,
            onSelect: () =>
              node.type === "folder"
                ? storeMoveFolder(node.id, f.id)
                : storeMoveDataset(node.id, f.id),
          })),
      ];
      return targets;
    },
    [folderNodes, index, storeMoveFolder, storeMoveDataset],
  );

  const colorSubmenu = useCallback(
    (node: FSNode): MenuItem[] =>
      FOLDER_COLORS.map((c) => ({
        id: `color-${c.value}`,
        label: c.name,
        onSelect: () => setFolderColorById(node.id, c.value),
        accessory: (
          <span className="flex items-center gap-1.5">
            <span
              className="h-3.5 w-3.5 rounded-full border border-border"
              style={{ backgroundColor: c.value }}
            />
            {node.color === c.value && <Check className="h-3.5 w-3.5 text-primary" />}
          </span>
        ),
      })),
    [setFolderColorById],
  );

  const menuItems = useMemo<MenuItem[]>(() => {
    if (!menu) return [];
    const node = menu.node;
    if (node.type === "folder") {
      const isRoot = node.id === ROOT_ID;
      return [
        {
          id: "open",
          label: "Ouvrir",
          icon: FolderPlus,
          onSelect: () => navigateInto(node),
        },
        {
          id: "ask-moudir",
          label: "Résumer avec Moudir IA",
          icon: Sparkles,
          onSelect: () => askMoudirAbout(`le contenu du dossier « ${node.name} »`),
        },
        {
          id: "rename",
          label: "Renommer",
          icon: Pencil,
          disabled: isRoot,
          onSelect: () => beginRename(node),
        },
        {
          id: "duplicate",
          label: "Dupliquer",
          icon: Copy,
          disabled: isRoot,
          onSelect: () => duplicateFolder(node),
        },
        {
          id: "color",
          label: "Couleur",
          icon: Palette,
          disabled: isRoot,
          submenu: colorSubmenu(node),
        },
        {
          id: "star",
          label: node.starred ? "Retirer l'étoile" : "Mettre en avant",
          icon: Star,
          disabled: isRoot,
          onSelect: () => handleStar(node.id),
        },
        {
          id: "move",
          label: "Déplacer vers…",
          icon: Folder,
          disabled: isRoot,
          submenu: moveSubmenu(node),
        },
        {
          id: "delete",
          label: "Supprimer le dossier",
          icon: Trash2,
          danger: true,
          disabled: isRoot,
          separator: true,
          onSelect: () => setConfirmDelete(node),
        },
      ];
    }
    // Dataset or managed export menu
    const localPath = node.localPath;
    return [
      {
        id: "preview",
        label: localPath ? "Modifier dans l’app" : "Aperçu",
        icon: localPath ? Pencil : Eye,
        onSelect: () => navigateInto(node),
      },
      ...(!node.localPath
        ? [
            {
              id: "ask-moudir",
              label: "Analyser avec Moudir IA",
              icon: Sparkles,
              onSelect: () => askMoudirAbout(node.name, node.id),
            },
          ]
        : []),
      ...(!node.localPath
        ? [
            {
              id: "report",
              label: "Analyser dans le Rapport",
              icon: BarChart3,
              onSelect: () => handleOpenReport(node.id),
            },
          ]
        : []),
      {
        id: "star",
        label: node.starred ? "Retirer l'étoile" : "Mettre en avant",
        icon: Star,
        onSelect: () => handleStar(node.id),
      },
      {
        id: "move",
        label: "Déplacer vers…",
        icon: Folder,
        submenu: moveSubmenu(node),
      },
      {
        id: "remove",
        label: "Retirer du catalogue",
        icon: Trash2,
        danger: true,
        separator: true,
        onSelect: () => setConfirmDelete(node),
      },
    ];
  }, [
    menu,
    navigateInto,
    beginRename,
    duplicateFolder,
    colorSubmenu,
    handleStar,
    moveSubmenu,
    handleOpenReport,
  ]);

  const openContextMenu = useCallback((node: FSNode, x: number, y: number) => {
    setMenu({ node, x, y });
  }, []);

  // ── AI auto-organize ───────────────────────────────────────────────────────
  const handleAutoOrganize = useCallback(() => {
    setShowDateOrganize(true);
  }, []);

  // ── Desktop menu bus: route Catalogue menu items to existing handlers ───────
  useAppCommands("folders", {
    "new-folder": () => {
      setNewFolderName("");
      setShowNewFolder(true);
    },
    import: () => openDesktopApp("upload"),
    "auto-organize": () => {
      setShowDateOrganize(true);
    },
    layout: (payload) => {
      const mode = (payload as { mode?: "grid" | "list" } | undefined)?.mode;
      if (mode === "grid" || mode === "list") setLayout(mode);
    },
    sort: (payload) => {
      const key = (payload as { key?: SortKey } | undefined)?.key;
      if (key) {
        if (sortBy === key) setSortAsc((prev) => !prev);
        else {
          setSortBy(key);
          setSortAsc(true);
        }
      }
    },
    filter: (payload) => {
      const filter = (payload as { filter?: CatalogFilter } | undefined)?.filter;
      if (filter) changeFilter(filter);
    },
  });

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      {/* Header */}
      <header className="shrink-0 border-b border-border bg-card/30 px-4 py-2.5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-primary to-primary/70 p-2 shadow-sm">
              <HardDrive className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-none sm:text-lg">
                Catalogue de données
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                {fileNodes.length} jeux de données · {totalRows.toLocaleString("fr-FR")} lignes ·{" "}
                {folderNodes.length} dossier{folderNodes.length > 1 ? "s" : ""} ·{" "}
                {formatBytes(totalSize)}
              </p>
            </div>
          </div>

          {/* Integrated Search */}
          <div className="relative mx-2 hidden max-w-md flex-1 md:block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              aria-label="Rechercher dans le catalogue"
              placeholder="Rechercher un fichier ou un dossier…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-border bg-background py-1.5 pl-9 pr-8 text-sm placeholder-muted-foreground focus:border-primary focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
              >
                ×
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openDesktopApp("upload")}
              className="flex items-center gap-2 rounded-lg bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90"
            >
              <Upload className="h-4 w-4" /> Importer des données
            </button>
            <button
              type="button"
              onClick={handleAutoOrganize}
              title="Classer automatiquement les fichiers par date"
              className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent"
            >
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="hidden sm:inline">Classer par date</span>
            </button>
          </div>
        </div>

        {organizer.error && <div className="mt-2 text-xs text-amber-500">{organizer.error}</div>}
      </header>

      {/* Body: navigation | content | inspector */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: navigation & folders */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-card/20 xl:w-64">
          {/* Quick Access */}
          <div className="p-2">
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Navigation
            </div>
            <nav className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("all");
                  setCurrentFolderId(ROOT_ID);
                  setSelectedId(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeFilter === "all" && currentFolderId === ROOT_ID
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <HardDrive className="h-4 w-4 shrink-0" />
                  <span className="truncate">Tous les fichiers</span>
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground font-mono">
                  {fileNodes.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveFilter("starred");
                  setSelectedId(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeFilter === "starred"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Star className="h-4 w-4 shrink-0 text-yellow-500 fill-yellow-500/20" />
                  <span className="truncate">Favoris</span>
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground font-mono">
                  {starredNodes.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveFilter("recent");
                  setSelectedId(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeFilter === "recent"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Clock className="h-4 w-4 shrink-0 text-blue-500" />
                  <span className="truncate">Récents</span>
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground font-mono">
                  {filterCounts.recent ?? 0}
                </span>
              </button>
            </nav>
          </div>

          <div className="mx-3 my-1 border-t border-border" />

          {/* Dossiers section header */}
          <div className="flex items-center justify-between px-3 py-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Dossiers
            </span>
            <button
              type="button"
              onClick={() => {
                setNewFolderName("");
                setShowNewFolder(true);
              }}
              title="Nouveau dossier"
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span className="text-[11px]">Nouveau</span>
            </button>
          </div>

          {/* Folder tree */}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: drag-release surface clears DnD state; keyboard moves use the context menu. */}
          <div
            className="min-h-0 flex-1 px-2 pb-2"
            onMouseUp={() => {
              setDragging(null);
              setDragOver(null);
            }}
          >
            <FolderTree
              rows={treeRows}
              selected={activeFilter === "all" ? currentFolderId : ""}
              dragOver={dragOver}
              dragging={dragging}
              onToggle={toggleExpand}
              onSelect={(id) => {
                setActiveFilter("all");
                handleSelectTreeFolder(id);
              }}
              onStar={handleStar}
              onDragStart={setDragging}
              onDragOver={scheduleDragOver}
              onDrop={handleDrop}
            />
          </div>
        </aside>

        {/* Center: content */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="shrink-0 space-y-2 border-b border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Breadcrumbs */}
              <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                {breadcrumb.map((item, idx) => (
                  <span key={item.id} className="flex items-center gap-1">
                    {idx > 0 && <ChevronRight className="h-3 w-3" />}
                    <button
                      type="button"
                      onClick={() => {
                        if (item.id === ROOT_ID) {
                          setActiveFilter("all");
                          setCurrentFolderId(ROOT_ID);
                          setSelectedId(null);
                        } else if (!item.id.startsWith("filter-")) {
                          setActiveFilter("all");
                          setCurrentFolderId(item.id);
                          setSelectedId(item.id);
                        }
                      }}
                      className={`rounded px-1 py-0.5 transition-colors hover:bg-accent hover:text-foreground ${
                        idx === breadcrumb.length - 1 ? "font-semibold text-foreground" : ""
                      }`}
                    >
                      {item.name}
                    </button>
                  </span>
                ))}
              </div>

              {/* Sort + View Mode */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  {(["name", "size", "updated", "quality"] as const).map((s) => {
                    const labels: Record<SortKey, string> = {
                      name: "Nom",
                      size: "Taille",
                      updated: "Modifié",
                      quality: "Qualité",
                    };
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          if (sortBy === s) setSortAsc(!sortAsc);
                          else {
                            setSortBy(s);
                            setSortAsc(true);
                          }
                        }}
                        className={`rounded px-1.5 py-1 text-xs transition-colors ${
                          sortBy === s
                            ? "bg-primary/20 text-primary font-medium"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {labels[s]}
                        {sortBy === s ? (sortAsc ? " ↑" : " ↓") : ""}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5">
                  {(
                    [
                      ["list", List],
                      ["grid", Grid3x3],
                    ] as const
                  ).map(([mode, Icon]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-label={mode === "list" ? "Afficher en liste" : "Afficher en grille"}
                      onClick={() => setLayout(mode)}
                      className={`rounded p-1 transition-colors ${
                        layout === mode
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Mobile search bar if screen < md */}
            <div className="relative md:hidden">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                aria-label="Rechercher dans le catalogue"
                placeholder="Rechercher un fichier ou un dossier…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-border bg-card py-1.5 pl-8 pr-3 text-xs placeholder-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            {/* Filter chips & item count */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <FilterChips active={activeFilter} counts={filterCounts} onChange={changeFilter} />
              <span className="text-xs text-muted-foreground">
                {activeFilter === "all"
                  ? `${filteredChildren.length} élément${filteredChildren.length === 1 ? "" : "s"}`
                  : `${filteredChildren.length} résultat${
                      filteredChildren.length === 1 ? "" : "s"
                    }`}
              </span>
            </div>
          </div>

          {/* Drop-to-root surface + items */}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: explorer surface accepts drops to move items to the current folder; keyboard moves are done via the context menu. */}
          <div
            className="min-h-0 flex-1 p-3"
            onMouseUp={() => {
              setDragging(null);
              setDragOver(null);
            }}
            onDragOver={(e) => {
              // Allow dropping on empty background → drop into current folder.
              e.preventDefault();
            }}
            onDrop={(e) => {
              if (e.target === e.currentTarget) handleDrop(currentFolder?.id ?? ROOT_ID);
            }}
          >
            {filteredChildren.length === 0 ? (
              <EmptyState
                hasCatalogItems={fileNodes.length > 0 || folderNodes.length > 0}
                filtered={activeFilter !== "all" || Boolean(searchQuery.trim())}
                isRoot={currentFolderId === ROOT_ID}
                onImport={() => openDesktopApp("upload")}
                onNewFolder={() => setShowNewFolder(true)}
              />
            ) : (
              <ExplorerView
                nodes={filteredChildren}
                selected={selectedId ?? currentFolderId}
                dragOver={dragOver}
                dragging={dragging}
                layout={layout}
                childCounts={childCounts}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelect}
                onOpen={navigateInto}
                onSelect={handleSelectNode}
                onStar={handleStar}
                onContextMenu={openContextMenu}
                onDragStart={setDragging}
                onDragOverFolder={scheduleDragOver}
                onDropOnFolder={handleDrop}
              />
            )}
          </div>
        </section>

        {/* Right: Inspecteur */}
        <aside className="hidden w-72 shrink-0 flex-col overflow-y-auto border-l border-border bg-card/20 p-3.5 xl:flex">
          <DetailsPanel
            node={inspectedNode}
            childCount={
              inspectedNode?.type === "folder"
                ? (childCounts.get(inspectedNode.id) ?? 0)
                : undefined
            }
            folderSize={
              inspectedNode?.type === "folder"
                ? (folderSizes.get(inspectedNode.id) ?? 0)
                : undefined
            }
            onOpen={navigateInto}
            onStar={handleStar}
            onRename={beginRename}
            onPreview={setPreviewId}
            onOpenReport={handleOpenReport}
            onAskMoudir={(name) => askMoudirAbout(name, inspectedNode?.id)}
          />
        </aside>
      </div>

      {/* Inline rename overlay (anchored modal — simple + robust) */}
      <RenameModal
        open={Boolean(renamingId)}
        value={renameValue}
        onChange={setRenameValue}
        onCommit={commitRename}
        onClose={() => setRenamingId(null)}
      />

      {/* New folder overlay */}
      <NewFolderModal
        open={showNewFolder}
        folderName={newFolderName}
        parentName={
          currentFolderId === ROOT_ID
            ? "Tous les fichiers"
            : (currentFolder?.name ?? "Tous les fichiers")
        }
        onChange={setNewFolderName}
        onCreate={handleCreateFolder}
        onClose={() => setShowNewFolder(false)}
      />

      {/* Date & temporal AI organize modal */}
      <DateOrganizeModal
        open={showDateOrganize}
        onClose={() => setShowDateOrganize(false)}
        onApplied={(count) => {
          if (count > 0) setExpanded((prev) => new Set(prev).add(ROOT_ID));
        }}
      />

      {/* Delete confirm overlay */}
      <DeleteConfirmModal
        node={confirmDelete}
        onConfirm={performDelete}
        onClose={() => setConfirmDelete(null)}
      />
      <BulkRemoveConfirmModal
        datasetCount={confirmBulkRemove?.filter((node) => !node.localPath).length ?? 0}
        documentCount={confirmBulkRemove?.filter((node) => Boolean(node.localPath)).length ?? 0}
        onConfirm={confirmBulkRemoval}
        onClose={() => setConfirmBulkRemove(null)}
      />

      {/* Context menu */}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />
      )}

      {/* Dataset preview ("review of the file") */}
      {previewDataset && (
        <DatasetPreview
          dataset={previewDataset}
          onClose={closePreview}
          onAskMoudir={() => {
            askMoudirAbout(previewDataset.name, previewDataset.id);
            closePreview();
          }}
        />
      )}

      {/* Bulk action bar (multi-selected datasets) */}
      <BulkActionBar
        count={selectedIds.size}
        documentCount={selectedDocumentCount}
        folders={bulkFolders}
        onMove={bulkMove}
        onStar={bulkStar}
        onRemove={bulkRemove}
        onClear={clearSelection}
        onAskMoudir={() => {
          const selectedDatasets = Array.from(selectedIds)
            .map((id) => index.byId.get(id))
            .filter((n): n is FSNode => !!n && n.type !== "folder")
            .map((n) => ({ id: n.id, name: n.name }));
          if (selectedDatasets.length > 0) {
            askMoudirAboutDatasets(selectedDatasets);
          }
        }}
      />

      {/* Auto-organize toast */}
      <AnimatePresence>
        {organizer.running && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-4 right-4 z-[var(--z-toast)] flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-2xl"
          >
            <Sparkles className="h-4 w-4 animate-pulse text-primary" />
            <div className="text-sm">
              Classement des jeux de données…
              {organizer.progress?.message ? (
                <span className="text-muted-foreground"> {organizer.progress.message}</span>
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
