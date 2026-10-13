import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";
import { STORAGE_KEYS } from "@/platform/storage";
import { createDrizzleStorage } from "@/platform/storage/drizzle-storage";

// A folder record stored in the catalog (not a dataset, just a container)
export interface CatalogFolder {
  id: string;
  name: string;
  parentId: string | null; // null = top-level under root
  starred: boolean;
  color?: string;
  createdAt: string; // ISO string (serialisable)
}

export interface CatalogExport {
  id: string;
  name: string;
  kind: "pdf" | "xlsx" | "pptx" | "docx";
  path: string;
  sourcePath?: string;
  sourceType?: string;
  size: number;
  createdAt: string;
}

interface FoldersStore {
  /** User-created folders */
  folders: CatalogFolder[];
  /** Maps datasetId -> folderId (null means "root" / top-level) */
  datasetFolderMap: Record<string, string | null>;
  /** Starred dataset IDs */
  starredDatasets: string[];
  /** Managed desktop/report exports */
  catalogExports: CatalogExport[];

  // Folder actions
  addFolder: (folder: Omit<CatalogFolder, "createdAt">) => void;
  removeFolder: (id: string) => void;
  renameFolder: (id: string, name: string) => void;
  starFolder: (id: string) => void;
  /** Move a folder to a new parent */
  moveFolder: (id: string, newParentId: string | null) => void;

  // Dataset placement
  moveDataset: (datasetId: string, folderId: string | null) => void;
  removeDatasetFromMap: (datasetId: string) => void;

  // Dataset starring
  starDataset: (datasetId: string) => void;

  // Catalog exports
  addCatalogExport: (exp: CatalogExport) => void;
  updateCatalogExport: (id: string, patch: Partial<CatalogExport>) => void;
  removeCatalogExport: (id: string) => void;
}

export const useFoldersStore = create<FoldersStore>()(
  persist(
    (set) => ({
      folders: [],
      datasetFolderMap: {},
      starredDatasets: [],
      catalogExports: [],

      addFolder: (folder) =>
        set((s) => {
          const index = s.folders.findIndex((f) => f.id === folder.id);
          if (index >= 0) {
            const next = [...s.folders];
            next[index] = { ...next[index], ...folder };
            return { folders: next };
          }
          return {
            folders: [...s.folders, { ...folder, createdAt: new Date().toISOString() }],
          };
        }),

      removeFolder: (id) =>
        set((s) => {
          // Collect all descendant folder IDs
          function descendants(fid: string): string[] {
            const children = s.folders.filter((f) => f.parentId === fid);
            return [fid, ...children.flatMap((c) => descendants(c.id))];
          }
          const toRemove = new Set(descendants(id));

          // Move orphaned datasets (those whose folder is removed) to root
          const newMap = { ...s.datasetFolderMap };
          for (const [dsId, fId] of Object.entries(newMap)) {
            if (fId !== null && toRemove.has(fId)) {
              newMap[dsId] = null;
            }
          }
          return {
            folders: s.folders.filter((f) => !toRemove.has(f.id)),
            datasetFolderMap: newMap,
          };
        }),

      renameFolder: (id, name) =>
        set((s) => ({
          folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)),
        })),

      starFolder: (id) =>
        set((s) => ({
          folders: s.folders.map((f) => (f.id === id ? { ...f, starred: !f.starred } : f)),
        })),

      moveFolder: (id, newParentId) =>
        set((s) => ({
          folders: s.folders.map((f) => (f.id === id ? { ...f, parentId: newParentId } : f)),
        })),

      moveDataset: (datasetId, folderId) =>
        set((s) => ({
          datasetFolderMap: { ...s.datasetFolderMap, [datasetId]: folderId },
        })),

      removeDatasetFromMap: (datasetId) =>
        set((s) => {
          const newMap = { ...s.datasetFolderMap };
          delete newMap[datasetId];
          return { datasetFolderMap: newMap };
        }),

      starDataset: (datasetId) =>
        set((s) => {
          const starred = s.starredDatasets.includes(datasetId)
            ? s.starredDatasets.filter((id) => id !== datasetId)
            : [...s.starredDatasets, datasetId];
          return { starredDatasets: starred };
        }),

      addCatalogExport: (exp) =>
        set((s) => ({
          catalogExports: [...s.catalogExports.filter((e) => e.id !== exp.id), exp],
        })),

      updateCatalogExport: (id, patch) =>
        set((s) => ({
          catalogExports: s.catalogExports.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        })),

      removeCatalogExport: (id) =>
        set((s) => ({
          catalogExports: s.catalogExports.filter((e) => e.id !== id),
        })),
    }),
    {
      name: STORAGE_KEYS.folders,
      version: 1,
      storage: createJSONStorage(() => createDrizzleStorage({ namespace: "store" })),
      // Backfill CatalogFolder defaults (starred:false, parentId:null) and
      // prune datasetFolderMap entries with malformed values.
      migrate: (persisted, _version) => {
        const prev = (persisted ?? {}) as Partial<FoldersStore>;

        const seenIds = new Set<string>();
        const folders: CatalogFolder[] = [];
        if (Array.isArray(prev.folders)) {
          for (const raw of prev.folders) {
            const f = (raw ?? {}) as Partial<CatalogFolder>;
            const id = f.id ?? "";
            if (id && seenIds.has(id)) continue;
            if (id) seenIds.add(id);
            folders.push({
              id,
              name: f.name ?? "",
              parentId: f.parentId ?? null,
              starred: f.starred ?? false,
              color: f.color,
              createdAt: f.createdAt ?? new Date().toISOString(),
            });
          }
        }

        const rawMap =
          prev.datasetFolderMap && typeof prev.datasetFolderMap === "object"
            ? prev.datasetFolderMap
            : {};
        const datasetFolderMap: Record<string, string | null> = {};
        for (const [key, value] of Object.entries(rawMap)) {
          if (value === null || typeof value === "string") {
            datasetFolderMap[key] = value;
          }
        }

        const starredDatasets = Array.isArray(prev.starredDatasets)
          ? prev.starredDatasets.filter((id): id is string => typeof id === "string")
          : [];

        const catalogExports: CatalogExport[] = Array.isArray(prev.catalogExports)
          ? prev.catalogExports.filter(
              (item): item is CatalogExport =>
                typeof item === "object" &&
                item !== null &&
                typeof item.id === "string" &&
                typeof item.name === "string" &&
                typeof item.path === "string",
            )
          : [];

        return { folders, datasetFolderMap, starredDatasets, catalogExports };
      },
      partialize: (s) => ({
        folders: s.folders,
        datasetFolderMap: s.datasetFolderMap,
        starredDatasets: s.starredDatasets,
        catalogExports: s.catalogExports,
      }),
    },
  ),
);

// ─── Selector hooks ─────────────────────────────────────────────────────────

export const useFoldersSlice = () =>
  useFoldersStore(
    useShallow((s) => ({
      folders: s.folders,
      datasetFolderMap: s.datasetFolderMap,
      starredDatasets: s.starredDatasets,
      catalogExports: s.catalogExports,
    })),
  );

export const useFoldersActions = () =>
  useFoldersStore(
    useShallow((s) => ({
      addFolder: s.addFolder,
      removeFolder: s.removeFolder,
      renameFolder: s.renameFolder,
      starFolder: s.starFolder,
      moveFolder: s.moveFolder,
      moveDataset: s.moveDataset,
      removeDatasetFromMap: s.removeDatasetFromMap,
      starDataset: s.starDataset,
      addCatalogExport: s.addCatalogExport,
      updateCatalogExport: s.updateCatalogExport,
      removeCatalogExport: s.removeCatalogExport,
    })),
  );
