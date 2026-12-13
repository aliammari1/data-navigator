"use client";

import type { CatalogDataset, CatalogExport, CatalogFolder } from "@dn/data-catalog/model";
import { createContext, type ReactNode, useContext } from "react";

/** A user-created catalog folder as the desktop file surfaces see it. */
export type DesktopCatalogFolder = CatalogFolder;

/** An exported document registered in the catalog. */
export type DesktopCatalogExport = CatalogExport;

/** A dataset as the desktop renders it; `tableName` is the legacy alias of `viewName`. */
export type DesktopDataset = CatalogDataset & { tableName?: string };

/**
 * Catalog and clipboard services the desktop file surfaces (file explorer, recycle bin, sticky
 * notes) need from the host. Bound once at the app boundary; the desktop never owns catalog
 * persistence.
 */
export interface DesktopFilesHost {
  useFolders(): DesktopCatalogFolder[];
  useCatalogExports(): DesktopCatalogExport[];
  useDatasetFolderMap(): Record<string, string | null>;
  useDatasets(): DesktopDataset[];
  /** Live preview rows of a dataset view (read-only query). */
  useTablePreview(
    tableName: string | null,
    limit: number,
  ): { data: Record<string, unknown>[] | undefined; isLoading: boolean };
  addFolder(folder: Omit<DesktopCatalogFolder, "createdAt">): void;
  removeFolder(id: string): void;
  renameFolder(id: string, name: string): void;
  moveFolder(id: string, parentId: string | null): void;
  moveDataset(datasetId: string, folderId: string | null): void;
  removeCatalogExport(id: string): void;
  setActiveDataset(id: string | null): void;
  removeDataset(id: string): void;
  renameDataset(id: string, name: string): void;
  exportDatasetToCsv(tableRef: string, filename: string): Promise<void>;
  exportDatasetToJson(tableRef: string, filename: string): Promise<void>;
  copyToClipboard(text: string): Promise<void>;
  /** Restores a dataset recovered from the bin; returns false when the payload is not a dataset. */
  restoreDataset(payload: unknown): boolean;
  copyText(text: string): Promise<void>;
}

const FilesContext = createContext<DesktopFilesHost | null>(null);

/** Binds host catalog services to the desktop file surfaces. */
export function DesktopFilesProvider({
  host,
  children,
}: {
  host: DesktopFilesHost;
  children: ReactNode;
}) {
  return <FilesContext.Provider value={host}>{children}</FilesContext.Provider>;
}

/** Reads the explicit host binding of the desktop file surfaces. */
export function useDesktopFilesHost(): DesktopFilesHost {
  const host = useContext(FilesContext);
  if (!host) {
    throw new Error("Desktop file surfaces require DesktopFilesProvider");
  }
  return host;
}
