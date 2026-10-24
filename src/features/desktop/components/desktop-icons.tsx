"use client";

import {
  FileSpreadsheet,
  FileText,
  FolderClosed,
  type LucideIcon,
  MonitorSmartphone,
  Presentation,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Dataset, useDataStore } from "@/core/stores/data-store";
import {
  type CatalogFolder,
  useFoldersActions,
  useFoldersStore,
} from "@/core/stores/folders-store";
import {
  type ContextMenuState,
  IconContextMenu,
  type MenuItem,
} from "@/features/desktop/components/icon-context-menu";
import { useContextBusActions } from "@/features/desktop/core/context-bus";
import { buildDatasetMenu, buildFolderMenu } from "@/features/desktop/core/data-context-menus";
import { type DesktopDragPayload, readDrag, serializeDrag } from "@/features/desktop/core/dnd";
import {
  findFreeIconPosition,
  ICON_HEIGHT,
  ICON_WIDTH,
  layoutDesktopIcons,
} from "@/features/desktop/core/icon-layout";
import { askMoudir as askMoudirBridge } from "@/features/desktop/core/moudir-bridge";
import {
  copyToClipboard,
  exportDatasetToCsv,
  exportDatasetToJson,
} from "@/features/desktop/lib/data-exporter";
import {
  type DesktopFile,
  useDesktopActions,
  useDesktopFiles,
  useIconPositions,
  useRecycleBin,
} from "@/features/desktop/store/desktop-store";

/**
 * Windows-style desktop icons: Recycle Bin, "Ce PC", live icons per
 * top-level catalog folder and root dataset. Icons are pointer-draggable
 * (positions persist), double-click to open, right-click for a context menu.
 * Dropping a folder or dataset onto the Recycle Bin soft-deletes it; dropping
 * a dataset onto a folder places it inside that folder.
 */

interface IconDescriptor {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
  kind: "recycle" | "this-pc" | "folder" | "dataset" | "file";
  folder?: CatalogFolder;
  dataset?: Dataset;
  file?: DesktopFile;
}

function getDesktopFileIcon(kind: DesktopFile["kind"]): { icon: LucideIcon; color: string } {
  switch (kind) {
    case "xlsx":
      return { icon: FileSpreadsheet, color: "142 65% 42%" };
    case "docx":
      return { icon: FileText, color: "217 91% 60%" };
    case "pptx":
      return { icon: Presentation, color: "25 90% 55%" };
    case "csv":
      return { icon: FileSpreadsheet, color: "160 60% 45%" };
    case "json":
    case "report":
      return { icon: FileText, color: "262 83% 58%" };
    default:
      return { icon: FileText, color: "350 89% 60%" };
  }
}

export function DesktopIcons() {
  const folders = useFoldersStore((s) => s.folders);
  const datasets = useDataStore((s) => s.datasets);
  const desktopFiles = useDesktopFiles();
  const catalogExports = useFoldersStore((s) => s.catalogExports);
  const removeDataset = useDataStore((s) => s.removeDataset);
  const updateDataset = useDataStore((s) => s.updateDataset);
  const positions = useIconPositions();
  const recycleBin = useRecycleBin();
  const {
    setIconPosition,
    openApp,
    recycle,
    addDesktopFile,
    removeDesktopFile,
    renameDesktopFile,
    setInspectorOpen,
  } = useDesktopActions();
  const { removeFolder, renameFolder, moveFolder, moveDataset } = useFoldersActions();
  const setActiveDataset = useDataStore((s) => s.setActiveDataset);
  const datasetFolderMap = useFoldersStore((s) => s.datasetFolderMap);
  const { setSelection, clearSelection } = useContextBusActions();

  // Reconcile cataloged exports onto the desktop workspace so previously exported
  // files (PDF, XLSX, PPTX, DOCX) appear on the desktop shell next to desktop folders.
  useEffect(() => {
    if (!catalogExports.length) return;
    const recycledExportIds = new Set(
      recycleBin
        .filter((r) => r.kind === "file")
        .map((r) => (r.payload?.file as DesktopFile | undefined)?.exportId)
        .filter(Boolean),
    );
    const existingExportIds = new Set(desktopFiles.map((f) => f.exportId).filter(Boolean));
    const existingNames = new Set(desktopFiles.map((f) => f.name));

    for (const exp of catalogExports) {
      if (
        !existingExportIds.has(exp.id) &&
        !recycledExportIds.has(exp.id) &&
        !existingNames.has(exp.name)
      ) {
        addDesktopFile({
          id: `file-${exp.id}`,
          exportId: exp.id,
          name: exp.name,
          kind: exp.kind,
          path: exp.path,
          size: exp.size,
          createdAt: new Date(exp.createdAt).getTime() || Date.now(),
        });
      }
    }
  }, [catalogExports, desktopFiles, recycleBin, addDesktopFile]);

  const [selected, setSelected] = useState<string | null>(null);
  // Marquee rubber-band multi-selection (icon ids covered by the drag box).
  const [multi, setMulti] = useState<Set<string>>(() => new Set());
  const [menu, setMenu] = useState<(ContextMenuState & { items: MenuItem[] }) | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const dragInfo = useRef<{ id: string; offX: number; offY: number; moved: boolean } | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const update = () => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        setBounds((current) =>
          current.width === rect.width && current.height === rect.height
            ? current
            : { width: rect.width, height: rect.height },
        );
      }
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    if (canvasRef.current) observer?.observe(canvasRef.current);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  // Rubber-band marquee state (empty-canvas drag selects icons).
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null,
  );
  const marqueeRef = useRef<{ startX: number; startY: number } | null>(null);

  // Spring-loaded folder: hovering a dataset/folder drag over a folder icon for
  // ~600ms opens the Folders app focused on that folder.
  const springTimer = useRef<number | null>(null);
  const springTarget = useRef<string | null>(null);
  const [springFolder, setSpringFolder] = useState<string | null>(null);

  const clearSpring = useCallback(() => {
    if (springTimer.current !== null) {
      window.clearTimeout(springTimer.current);
      springTimer.current = null;
    }
    springTarget.current = null;
    setSpringFolder(null);
  }, []);

  useEffect(() => () => clearSpring(), [clearSpring]);

  const seenFolderIds = new Set<string>();
  const desktopFolders = folders.filter((f) => {
    if (f.parentId !== null || !f.id || seenFolderIds.has(f.id)) return false;
    seenFolderIds.add(f.id);
    return true;
  });

  const seenDatasetIds = new Set<string>();
  const desktopDatasets = datasets.filter((ds) => {
    if (datasetFolderMap[ds.id] || !ds.id || seenDatasetIds.has(ds.id)) return false;
    seenDatasetIds.add(ds.id);
    return true;
  });

  const seenFileIds = new Set<string>();
  const uniqueDesktopFiles = desktopFiles.filter((f) => {
    if (!f.id || seenFileIds.has(f.id)) return false;
    seenFileIds.add(f.id);
    return true;
  });

  const icons: IconDescriptor[] = [
    {
      id: "recycle-bin",
      label: recycleBin.length ? `Corbeille (${recycleBin.length})` : "Corbeille",
      icon: Trash2,
      color: "210 8% 50%",
      kind: "recycle",
    },
    {
      id: "this-pc",
      label: "Ce PC",
      icon: MonitorSmartphone,
      color: "210 60% 50%",
      kind: "this-pc",
    },
    ...desktopFolders.map((f) => ({
      id: `folder:${f.id}`,
      label: f.name || "Dossier",
      icon: FolderClosed,
      color: f.color ? hexToHsl(f.color) : "38 70% 52%",
      kind: "folder" as const,
      folder: f,
    })),
    ...desktopDatasets.map((ds) => ({
      id: `dataset:${ds.id}`,
      label: ds.name || "Jeu de données",
      icon: FileSpreadsheet,
      color: "142 65% 42%",
      kind: "dataset" as const,
      dataset: ds,
    })),
    ...uniqueDesktopFiles.map((f) => {
      const visual = getDesktopFileIcon(f.kind);
      return {
        id: `file:${f.id}`,
        label: f.name || "Fichier",
        icon: visual.icon,
        color: visual.color,
        kind: "file" as const,
        file: f,
      };
    }),
  ];

  const iconPositions = layoutDesktopIcons(
    icons.map((icon) => icon.id),
    positions,
    bounds,
  );
  const posFor = (id: string) => iconPositions[id];

  const folderDatasetCount = useCallback(
    (folderId: string) => Object.values(datasetFolderMap).filter((fid) => fid === folderId).length,
    [datasetFolderMap],
  );

  const openIcon = useCallback(
    (d: IconDescriptor) => {
      if (d.kind === "recycle") openApp("recycle-bin");
      else if (d.kind === "this-pc") openApp("folders");
      else if (d.kind === "folder" && d.folder)
        openApp("folders", { props: { initialFolderId: d.folder.id }, forceNew: false });
      else if (d.kind === "dataset" && d.dataset) {
        setActiveDataset(d.dataset.id);
        openApp("telecom", {
          title: d.dataset.name || "Rapport Télécom",
          props: { datasetId: d.dataset.id },
        });
      } else if (d.kind === "file" && d.file) {
        if (d.file.kind === "pdf") {
          openApp("pdf-viewer", {
            title: d.file.name,
            props: { fileId: d.file.id, file: d.file },
          });
        } else if (d.file.exportId) {
          openApp("document-editor", {
            title: d.file.name,
            props: { exportId: d.file.exportId, fileId: d.file.id, file: d.file },
          });
        } else {
          openApp("document-editor", {
            title: d.file.name,
            props: { fileId: d.file.id, file: d.file },
          });
        }
      }
    },
    [openApp, setActiveDataset],
  );

  // Select an icon: track local highlight + publish to the context bus so the
  // Inspector / Quick Look (Space) follow the selection.
  const selectIcon = useCallback(
    (d: IconDescriptor) => {
      setSelected(d.id);
      setMulti(new Set());
      if (d.kind === "folder" && d.folder) {
        setSelection({ kind: "folder", id: d.folder.id, label: d.folder.name || "Dossier" });
      } else if (d.kind === "dataset" && d.dataset) {
        setSelection({ kind: "dataset", id: d.dataset.id, label: d.dataset.name });
      } else if (d.kind === "file" && d.file) {
        setSelection({
          kind: "file",
          id: d.file.id,
          label: d.file.name,
          meta: {
            fileId: d.file.id,
            file: d.file,
            kind: d.file.kind,
            size: d.file.size,
            dataUrl: d.file.dataUrl,
            metadata: d.file.metadata,
          },
        });
      } else {
        clearSelection();
      }
    },
    [setSelection, clearSelection],
  );

  // Pointer drag to reposition + drop detection.
  const onPointerDown = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const idx = icons.findIndex((i) => i.id === id);
    const start = posFor(id);
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    dragInfo.current = {
      id,
      offX: e.clientX - (canvasRect?.left ?? 0) - start.x,
      offY: e.clientY - (canvasRect?.top ?? 0) - start.y,
      moved: false,
    };
    selectIcon(icons[idx]);
    setDrag({ id, x: start.x, y: start.y });
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const info = dragInfo.current;
    if (!info) return;
    info.moved = true;
    const rect = canvasRef.current?.getBoundingClientRect();
    setDrag({
      id: info.id,
      x: e.clientX - (rect?.left ?? 0) - info.offX,
      y: e.clientY - (rect?.top ?? 0) - info.offY,
    });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const info = dragInfo.current;
    dragInfo.current = null;
    if (!info) return;
    const finalPos = {
      x: e.clientX - (canvasRef.current?.getBoundingClientRect().left ?? 0) - info.offX,
      y: e.clientY - (canvasRef.current?.getBoundingClientRect().top ?? 0) - info.offY,
    };
    setDrag(null);
    if (!info.moved) return;

    // Drop-target detection.
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const dropTarget = el?.closest<HTMLElement>("[data-drop]");
    const drop = dropTarget?.dataset.drop;
    if (drop === "recycle") {
      if (info.id.startsWith("folder:")) {
        const fid = info.id.slice("folder:".length);
        const folder = folders.find((f) => f.id === fid);
        if (folder) {
          recycle({ id: `rb-${fid}`, kind: "folder", name: folder.name, payload: { folder } });
          removeFolder(fid);
        }
        return;
      }
      if (info.id.startsWith("dataset:")) {
        const dsId = info.id.slice("dataset:".length);
        const ds = datasets.find((d) => d.id === dsId);
        if (ds) {
          recycle({
            id: `rb-ds-${dsId}`,
            kind: "dataset",
            name: ds.name,
            payload: { dataset: ds },
          });
          removeDataset(dsId);
        }
        return;
      }
      if (info.id.startsWith("file:")) {
        const fileId = info.id.slice("file:".length);
        const file = desktopFiles.find((f) => f.id === fileId);
        if (file) {
          recycle({
            id: `rb-file-${fileId}`,
            kind: "file",
            name: file.name,
            payload: { file },
          });
          removeDesktopFile(fileId);
        }
        return;
      }
    }
    if (drop?.startsWith("folder:")) {
      const targetId = drop.slice("folder:".length);
      if (info.id.startsWith("folder:")) {
        const srcId = info.id.slice("folder:".length);
        if (targetId !== srcId) moveFolder(srcId, targetId);
        return;
      }
      if (info.id.startsWith("dataset:")) {
        const dsId = info.id.slice("dataset:".length);
        moveDataset(dsId, targetId);
        return;
      }
    }
    setIconPosition(
      info.id,
      findFreeIconPosition(
        finalPos,
        icons.filter((icon) => icon.id !== info.id).map((icon) => posFor(icon.id)),
        bounds,
      ),
    );
  };

  const openMenu = (e: React.MouseEvent, d: IconDescriptor) => {
    e.preventDefault();
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent("desktop:close-context-menu"));
    selectIcon(d);
    let items: MenuItem[];
    if (d.kind === "folder" && d.folder) {
      const folder = d.folder;
      items = [
        ...buildFolderMenu(
          { id: folder.id, name: folder.name || "Dossier" },
          {
            openApp,
            setSelection: (sel) => {
              setSelection(sel);
              setInspectorOpen(true);
            },
            askMoudir: (prompt) => {
              askMoudirBridge(prompt, { openApp });
            },
          },
        ),
        { separator: true },
        {
          label: "Ouvrir le rapport (analytique figée)",
          onClick: () => {
            const first = Object.entries(datasetFolderMap).find(
              ([, fid]) => fid === folder.id,
            )?.[0];
            if (first) setActiveDataset(first);
            openApp("telecom");
          },
        },
        {
          label: "Renommer",
          onClick: () => {
            const name = window.prompt("Renommer le dossier", folder.name);
            if (name?.trim()) renameFolder(folder.id, name.trim());
          },
        },
        { separator: true },
        {
          label: "Supprimer",
          danger: true,
          onClick: () => {
            recycle({
              id: `rb-${folder.id}`,
              kind: "folder",
              name: folder.name,
              payload: { folder },
            });
            removeFolder(folder.id);
          },
        },
      ];
    } else if (d.kind === "dataset" && d.dataset) {
      const ds = d.dataset;
      items = [
        ...buildDatasetMenu(
          {
            id: ds.id,
            name: ds.name,
            tableName: ds.viewName || ds.tableName || ds.name,
          },
          {
            openApp,
            setActiveDataset,
            setSelection: (sel) => {
              setSelection(sel);
              setInspectorOpen(true);
            },
            exportCsv: async (_id, name) => {
              const tableRef = ds.viewName || ds.tableName || name;
              await exportDatasetToCsv(tableRef, `${name}.csv`);
            },
            exportJson: async (_id, name) => {
              const tableRef = ds.viewName || ds.tableName || name;
              await exportDatasetToJson(tableRef, `${name}.json`);
            },
            copySqlQuery: async (tableName) => {
              await copyToClipboard(`SELECT * FROM "${tableName}" LIMIT 25;`);
            },
            askMoudir: (prompt) => {
              askMoudirBridge(prompt, { datasetId: ds.id, openApp });
            },
          },
        ),
        {
          label: "Aperçu rapide (Espace)",
          onClick: () => {
            window.dispatchEvent(new CustomEvent("desktop:quick-look-open"));
          },
        },
        { separator: true },
        {
          label: "Renommer",
          onClick: () => {
            const newName = window.prompt("Renommer le jeu de données", ds.name);
            if (newName?.trim()) updateDataset(ds.id, { name: newName.trim() });
          },
        },
        { separator: true },
        {
          label: "Supprimer",
          danger: true,
          onClick: () => {
            recycle({
              id: `rb-ds-${ds.id}`,
              kind: "dataset",
              name: ds.name,
              payload: { dataset: ds },
            });
            removeDataset(ds.id);
          },
        },
      ];
    } else if (d.kind === "file" && d.file) {
      const file = d.file;
      items = [
        { label: "Ouvrir", onClick: () => openIcon(d) },
        {
          label: "Aperçu rapide (Espace)",
          onClick: () => {
            window.dispatchEvent(new CustomEvent("desktop:quick-look-open"));
          },
        },
        ...(file.kind === "pdf"
          ? [
              {
                label: "Ouvrir dans le Lecteur PDF",
                onClick: () =>
                  openApp("pdf-viewer", {
                    title: file.name,
                    props: { fileId: file.id, file },
                  }),
              },
            ]
          : []),
        ...(file.exportId
          ? [
              {
                label: "Ouvrir dans l'Éditeur",
                onClick: () =>
                  openApp("document-editor", {
                    title: file.name,
                    props: { exportId: file.exportId, fileId: file.id, file },
                  }),
              },
            ]
          : []),
        {
          label: "Inspecter le document",
          onClick: () => {
            setSelection({
              kind: "file",
              id: file.id,
              label: file.name,
              meta: {
                ...file.metadata,
                size: file.size,
                kind: file.kind,
                dataUrl: file.dataUrl,
              },
            });
            setInspectorOpen(true);
          },
        },
        {
          label: "Demander à Moudir",
          onClick: () => {
            askMoudirBridge(
              `Analyse le document « ${file.name} » et synthétise les points critiques, métriques et recommandations.`,
              {
                openApp,
                file: {
                  id: file.id,
                  name: file.name,
                  url: file.dataUrl,
                  format: file.kind,
                  metadata: file.metadata,
                },
              },
            );
          },
        },
        {
          label: "Synthèse IA",
          onClick: () => {
            openApp("pdf-viewer", {
              title: file.name,
              props: { fileId: file.id, file, initialTab: "ai" },
            });
          },
        },
        {
          label: "Télécharger",
          onClick: () => {
            if (file.dataUrl) {
              const a = document.createElement("a");
              a.href = file.dataUrl;
              a.download = file.name;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            }
          },
        },
        {
          label: "Renommer",
          onClick: () => {
            const newName = window.prompt("Renommer le fichier", file.name);
            if (newName?.trim()) renameDesktopFile(file.id, newName.trim());
          },
        },
        { separator: true },
        {
          label: "Supprimer",
          danger: true,
          onClick: () => {
            recycle({
              id: `rb-file-${file.id}`,
              kind: "file",
              name: file.name,
              payload: { file },
            });
            removeDesktopFile(file.id);
          },
        },
      ];
    } else if (d.kind === "recycle") {
      items = [
        { label: "Ouvrir", onClick: () => openIcon(d) },
        { separator: true },
        { label: "Ouvrir la corbeille", onClick: () => openApp("recycle-bin") },
      ];
    } else {
      items = [
        { label: "Ouvrir", onClick: () => openIcon(d) },
        { separator: true },
        { label: "Gérer les dossiers", onClick: () => openApp("folders") },
      ];
    }
    setMenu({ x: e.clientX, y: e.clientY, items });
  };

  // ─── Marquee rubber-band multi-select (drag a box on empty canvas) ──────────
  // Icon hit-box is the ~80px (w-20) wide tile starting at its stored position.
  const iconsInRect = (r: { x: number; y: number; w: number; h: number }) => {
    const hit = new Set<string>();
    icons.forEach((d) => {
      const p = posFor(d.id);
      const overlap =
        p.x < r.x + r.w && p.x + ICON_WIDTH > r.x && p.y < r.y + r.h && p.y + ICON_HEIGHT > r.y;
      if (overlap) hit.add(d.id);
    });
    return hit;
  };

  const onCanvasPointerDown = (e: React.PointerEvent) => {
    // Left button on the empty canvas only (icons stopPropagation on their own
    // pointerdown, so reaching here means an empty-area press).
    if (e.button !== 0) return;
    setSelected(null);
    clearSelection();
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const x = e.clientX - (canvasRect?.left ?? 0);
    const y = e.clientY - (canvasRect?.top ?? 0);
    marqueeRef.current = { startX: x, startY: y };
    setMarquee({ x, y, w: 0, h: 0 });
    setMulti(new Set());
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onCanvasPointerMove = (e: React.PointerEvent) => {
    const m = marqueeRef.current;
    if (!m) return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const pointerX = e.clientX - (canvasRect?.left ?? 0);
    const pointerY = e.clientY - (canvasRect?.top ?? 0);
    const x = Math.min(m.startX, pointerX);
    const y = Math.min(m.startY, pointerY);
    const w = Math.abs(pointerX - m.startX);
    const h = Math.abs(pointerY - m.startY);
    const rect = { x, y, w, h };
    setMarquee(rect);
    setMulti(iconsInRect(rect));
  };
  const onCanvasPointerUp = () => {
    if (!marqueeRef.current) return;
    marqueeRef.current = null;
    setMarquee(null);
  };

  // ─── Spring-loaded folders (native HTML5 drag of a dataset/folder payload) ───
  const onFolderDragOver = (e: React.DragEvent, folderId: string) => {
    // Only react to our typed desktop drags; the MIME type is visible during
    // dragover even though payload data is not (per spec).
    if (!e.dataTransfer.types.includes("application/x-data-navigator")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (springTarget.current === folderId) return; // already arming this folder
    clearSpring();
    springTarget.current = folderId;
    setSpringFolder(folderId);
    springTimer.current = window.setTimeout(() => {
      openApp("folders", { props: { initialFolderId: folderId }, forceNew: false });
      clearSpring();
    }, 600);
  };
  const onFolderDragLeave = (e: React.DragEvent, folderId: string) => {
    if (springTarget.current !== folderId) return;
    // Ignore leave events bubbling from child elements still inside the tile.
    const next = e.relatedTarget as Node | null;
    if (next && (e.currentTarget as HTMLElement).contains(next)) return;
    clearSpring();
  };
  const onFolderDrop = (e: React.DragEvent, folderId: string) => {
    const payload = readDrag(e);
    if (!payload) return;
    e.preventDefault();
    clearSpring();
    // Re-parent a folder dropped onto another folder (mirrors pointer-drop).
    if (payload.kind === "folder" && payload.id !== folderId) {
      moveFolder(payload.id, folderId);
      return;
    }
    // A dataset dropped on a folder moves it inside that folder.
    if (payload.kind === "dataset" && payload.id) {
      moveDataset(payload.id, folderId);
      return;
    }
    // Any other drop on a folder opens it focused there.
    openApp("folders", { props: { initialFolderId: folderId }, forceNew: false });
  };

  // Folder/dataset/file icons are draggable so other windows/dock can receive them.
  const onIconDragStart = (e: React.DragEvent, d: IconDescriptor) => {
    if (d.kind === "folder" && d.folder) {
      const payload: DesktopDragPayload = {
        kind: "folder",
        id: d.folder.id,
        label: d.folder.name || "Dossier",
      };
      serializeDrag(e, payload);
    } else if (d.kind === "dataset" && d.dataset) {
      const payload: DesktopDragPayload = {
        kind: "dataset",
        id: d.dataset.id,
        label: d.dataset.name || "Jeu de données",
      };
      serializeDrag(e, payload);
    } else if (d.kind === "file" && d.file) {
      const payload: DesktopDragPayload = {
        kind: "file",
        id: d.file.id,
        label: d.file.name,
        meta: {
          fileId: d.file.id,
          file: d.file,
          kind: d.file.kind,
          size: d.file.size,
          metadata: d.file.metadata,
        },
      };
      serializeDrag(e, payload);
    } else {
      // Recycle / Ce PC are not draggable payloads.
      e.preventDefault();
    }
  };

  return (
    <>
      {icons.map((d) => {
        const base = posFor(d.id);
        const pos = drag?.id === d.id ? drag : base;
        const Icon = d.icon;
        const count = d.kind === "folder" && d.folder ? folderDatasetCount(d.folder.id) : undefined;
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: desktop icon — double-click opens, right-click menu, pointer-drag moves; keyboard users use the Start menu / folders app.
          <div
            key={d.id}
            data-drop={
              d.kind === "recycle"
                ? "recycle"
                : d.kind === "folder" && d.folder
                  ? `folder:${d.folder.id}`
                  : undefined
            }
            draggable={d.kind === "folder" || d.kind === "dataset" || d.kind === "file"}
            className={`absolute flex w-20 cursor-default select-none flex-col items-center gap-1 rounded-md p-2 text-center ${
              selected === d.id || multi.has(d.id)
                ? "bg-white/25 ring-1 ring-white/40"
                : "hover:bg-white/15"
            } ${springFolder === d.folder?.id ? "ring-2 ring-[hsl(var(--glass-accent))]" : ""} ${drag?.id === d.id ? "z-50 opacity-90" : "z-10"}`}
            // While dragging, ignore hit-testing on the dragged icon so
            // elementFromPoint can see the drop target (folder / recycle) beneath.
            style={{
              left: pos.x,
              top: pos.y,
              pointerEvents: drag?.id === d.id ? "none" : undefined,
            }}
            onPointerDown={(e) => onPointerDown(e, d.id)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onDoubleClick={() => openIcon(d)}
            onContextMenu={(e) => openMenu(e, d)}
            onDragStart={(e) => onIconDragStart(e, d)}
            onDragOver={
              d.kind === "folder" && d.folder
                ? (e) => onFolderDragOver(e, (d.folder as CatalogFolder).id)
                : undefined
            }
            onDragLeave={
              d.kind === "folder" && d.folder
                ? (e) => onFolderDragLeave(e, (d.folder as CatalogFolder).id)
                : undefined
            }
            onDrop={
              d.kind === "folder" && d.folder
                ? (e) => onFolderDrop(e, (d.folder as CatalogFolder).id)
                : undefined
            }
          >
            <span
              className="relative grid size-12 place-items-center rounded-lg border border-white/50 shadow-sm"
              style={{
                background: `linear-gradient(150deg, hsl(${d.color} / 0.22), hsl(${d.color} / 0.42))`,
              }}
            >
              <Icon className="size-7" style={{ color: `hsl(${d.color})` }} />
              {count !== undefined && count > 0 && (
                <span className="absolute -bottom-1 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-foreground px-1 font-mono text-xs font-bold tabular-nums text-background">
                  {count}
                </span>
              )}
              {d.kind === "dataset" && d.dataset?.format && (
                <span className="absolute -bottom-1 -right-1 grid h-4 min-w-4 place-items-center rounded bg-emerald-600 px-1 font-mono text-[9px] font-bold uppercase text-white shadow-xs">
                  {d.dataset.format}
                </span>
              )}
              {d.kind === "file" && (
                <span className="absolute -bottom-1 -right-1 grid h-4 min-w-4 place-items-center rounded bg-rose-600 px-1 font-mono text-[9px] font-bold uppercase text-white shadow-xs">
                  {d.file?.kind.toUpperCase() || "PDF"}
                </span>
              )}
            </span>
            <span className="line-clamp-2 text-xs font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
              {d.label}
            </span>
            {d.kind === "file" && d.file?.tags && d.file.tags.length > 0 && (
              <div
                className="mt-0.5 flex flex-wrap items-center justify-center gap-1 max-w-[80px]"
                data-testid={`desktop-icon-tags-${d.file.id}`}
              >
                {d.file.tags.slice(0, 2).map((t) => (
                  <span
                    key={t}
                    className="rounded bg-black/60 px-1 py-0.5 font-mono text-[8px] font-semibold text-white/90 shadow-2xs backdrop-blur-xs"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* Empty-canvas interaction surface: click-away clears selection, and a
          drag rubber-bands a multi-select marquee. Sits behind the icons (-z-10)
          so icons keep their own pointer handlers; icons stopPropagation on
          pointerdown so an empty-area press reaches this layer. */}
      <div
        ref={canvasRef}
        className="absolute inset-0 -z-10"
        // Canonical "empty desktop" surface: this full-bleed layer — not the bare
        // canvas — is what right-clicks on empty space actually land on, so the
        // desktop context menu keys off this marker (see Desktop onContextMenu).
        data-desktop-surface
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onCanvasPointerMove}
        onPointerUp={onCanvasPointerUp}
      />

      {/* Rubber-band marquee box */}
      {marquee && (
        <div
          className="pointer-events-none absolute z-40 rounded-sm border border-[hsl(var(--glass-accent))] bg-[hsl(var(--glass-accent)/0.15)]"
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}

      <IconContextMenu menu={menu} onClose={() => setMenu(null)} />
    </>
  );
}

function hexToHsl(hex: string): string {
  const m = hex.replace("#", "");
  if (m.length < 6) return "38 70% 52%";
  const r = Number.parseInt(m.slice(0, 2), 16) / 255;
  const g = Number.parseInt(m.slice(2, 4), 16) / 255;
  const b = Number.parseInt(m.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}
